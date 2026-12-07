// Reads lead files: Excel (.xlsx), CSV, and the tab-separated UTF-16 files Meta's Leads Center sometimes gives.
// No outside library: an .xlsx file is a zip of XML files, and Node can unzip it by itself.
import zlib from 'node:zlib';
import { parseCsv } from './util.js';

const MAX_UNZIPPED = 200 * 1024 * 1024; // refuses "zip bombs" (tiny files that unpack to gigabytes)

// The files inside a zip, by name. Only reads what it is asked for.
function unzip(buf) {
  let end = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error('not a zip');
  const count = buf.readUInt16LE(end + 10), files = new Map(); let p = buf.readUInt32LE(end + 16);
  for (let n = 0; n < count && buf.readUInt32LE(p) === 0x02014b50; n++) {
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28),
      el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), local = buf.readUInt32LE(p + 42);
    files.set(buf.toString('utf8', p + 46, p + 46 + nl), { method, size, local });
    p += 46 + nl + el + cl;
  }
  return name => {
    const f = files.get(name); if (!f) return null;
    const start = f.local + 30 + buf.readUInt16LE(f.local + 26) + buf.readUInt16LE(f.local + 28), data = buf.subarray(start, start + f.size);
    if (f.method === 0) return data.toString('utf8');
    if (f.method === 8) return zlib.inflateRawSync(data, { maxOutputLength: MAX_UNZIPPED }).toString('utf8');
    throw new Error('unsupported zip compression');
  };
}

const unxml = s => s.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[0-9a-f]+);/gi, (_, e) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[e.toLowerCase()]
  ?? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10))));
const texts = x => [...x.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => unxml(m[1])).join('');
const colIndex = letters => [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

// The first sheet of an Excel file, as rows of text.
export function readXlsx(buf) {
  const get = unzip(buf);
  const shared = [...(get('xl/sharedStrings.xml') || '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => texts(m[1]));
  let sheet = 'xl/worksheets/sheet1.xml';
  const rid = (get('xl/workbook.xml') || '').match(/<sheet\b[^>]*\br:id="([^"]+)"/)?.[1];
  const target = rid && (get('xl/_rels/workbook.xml.rels') || '').match(new RegExp(`<Relationship\\b[^>]*Id="${rid}"[^>]*Target="([^"]+)"`))?.[1]
    || rid && (get('xl/_rels/workbook.xml.rels') || '').match(new RegExp(`<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="${rid}"`))?.[1];
  if (target) sheet = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
  const xml = get(sheet) || get('xl/worksheets/sheet1.xml'); if (!xml) throw new Error('no sheet');
  const rows = [];
  for (const [, body] of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const r = []; let next = 0;
    for (const [, attrs, inner = ''] of body.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attrs.match(/\br="([A-Z]+)\d+"/), i = ref ? colIndex(ref[1]) : next, type = attrs.match(/\bt="(\w+)"/)?.[1];
      const v = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      r[i] = type === 's' ? shared[+v] ?? '' : type === 'inlineStr' ? texts(inner) : v != null ? unxml(v) : '';
      next = i + 1;
    }
    const row = Array.from(r, x => x ?? '');
    if (row.some(x => String(x).trim())) rows.push(row);
  }
  return rows;
}

// Any lead file, as rows of text.
export function readSheet(buf) {
  if (!buf?.length) return [];
  if (buf[0] === 0x50 && buf[1] === 0x4b) return readXlsx(buf); // "PK": a zip, so Excel
  let t = buf[0] === 0xff && buf[1] === 0xfe ? buf.toString('utf16le', 2) : buf[0] === 0xfe && buf[1] === 0xff ? Buffer.from(buf.subarray(2)).swap16().toString('utf16le') : buf.toString('utf8');
  t = t.replace(/^\uFEFF/, '');
  const first = t.split(/\r?\n/, 1)[0];
  return (first.split('\t').length > first.split(',').length) ? parseCsv(t, '\t') : parseCsv(t);
}

// Finds the right columns, whatever the file calls them (Meta uses full_name, email, phone_number).
export function findColumns(firstRow) {
  const h = firstRow.map(x => String(x).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());
  const isHeader = firstRow.every(x => !String(x).includes('@')) && h.some(x => /e ?mail/.test(x));
  if (!isHeader) { const e = firstRow.findIndex(x => String(x).includes('@')); return { header: false, email: e >= 0 ? e : 1, name: e === 0 ? 1 : 0, first: -1, last: -1, country: e === 1 || e < 0 ? 2 : -1, phone: -1, tags: -1 }; }
  const find = (...tests) => { for (const t of tests) { const i = h.findIndex(x => t.test(x)); if (i >= 0) return i; } return -1; };
  return {
    header: true,
    email: find(/^e ?mail( ?address)?$/, /\be ?mail\b/, /e ?mail/),
    name: find(/^(full ?name|name|your name|full name s)$/, /\bfull ?name\b/, /^name\b/),
    first: find(/^first ?name$/, /\bfirst ?name\b/), last: find(/^(last ?name|surname)$/, /\b(last ?name|surname)\b/),
    country: find(/^country$/, /\bcountry\b/), phone: find(/\b(phone|mobile|whatsapp)\b/), tags: find(/^tags?$/),
  };
}

// Country from an international phone number like +234 806 222 6124. Local numbers (starting with 0) are not guessed.
const CODES = { 1: 'United States or Canada', 1876: 'Jamaica', 1868: 'Trinidad and Tobago', 1242: 'Bahamas', 1246: 'Barbados',
  20: 'Egypt', 27: 'South Africa', 30: 'Greece', 31: 'Netherlands', 32: 'Belgium', 33: 'France', 34: 'Spain', 39: 'Italy', 41: 'Switzerland',
  44: 'United Kingdom', 46: 'Sweden', 47: 'Norway', 48: 'Poland', 49: 'Germany', 52: 'Mexico', 55: 'Brazil', 60: 'Malaysia', 61: 'Australia',
  62: 'Indonesia', 63: 'Philippines', 64: 'New Zealand', 65: 'Singapore', 81: 'Japan', 82: 'South Korea', 86: 'China', 90: 'Turkey', 91: 'India',
  92: 'Pakistan', 211: 'South Sudan', 212: 'Morocco', 213: 'Algeria', 216: 'Tunisia', 218: 'Libya', 220: 'Gambia', 221: 'Senegal', 223: 'Mali',
  224: 'Guinea', 225: "Cote d'Ivoire", 226: 'Burkina Faso', 227: 'Niger', 228: 'Togo', 229: 'Benin', 230: 'Mauritius', 231: 'Liberia',
  232: 'Sierra Leone', 233: 'Ghana', 234: 'Nigeria', 235: 'Chad', 236: 'Central African Republic', 237: 'Cameroon', 238: 'Cape Verde',
  240: 'Equatorial Guinea', 241: 'Gabon', 242: 'Congo', 243: 'DR Congo', 244: 'Angola', 245: 'Guinea-Bissau', 248: 'Seychelles', 249: 'Sudan',
  250: 'Rwanda', 251: 'Ethiopia', 252: 'Somalia', 253: 'Djibouti', 254: 'Kenya', 255: 'Tanzania', 256: 'Uganda', 257: 'Burundi',
  258: 'Mozambique', 260: 'Zambia', 261: 'Madagascar', 263: 'Zimbabwe', 264: 'Namibia', 265: 'Malawi', 266: 'Lesotho', 267: 'Botswana',
  268: 'Eswatini', 269: 'Comoros', 291: 'Eritrea', 351: 'Portugal', 353: 'Ireland', 880: 'Bangladesh', 966: 'Saudi Arabia', 971: 'United Arab Emirates', 972: 'Israel' };
export function countryFromPhone(p) {
  const s = String(p || '').replace(/^p:/i, '').trim(), digits = s.replace(/\D/g, '');
  const intl = s.startsWith('+') || s.startsWith('00') ? digits.replace(/^00/, '') : digits.length >= 11 && !digits.startsWith('0') ? digits : '';
  if (!intl) return '';
  for (const n of [4, 3, 2, 1]) if (CODES[intl.slice(0, n)]) return CODES[intl.slice(0, n)];
  return '';
}
