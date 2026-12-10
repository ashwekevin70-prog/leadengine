// The store in the browser: instant add to cart, the cart drawer, filters and search.
// Everything also works without this file (plain forms and links).
(() => {
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const drawer = $('#drawer'), panel = $('#dpanel');
  const update = d => {
    $$('[data-count]').forEach(e => { e.textContent = d.count; });
    const st = $('[data-sticky]'), tx = $('[data-sticky-text]');
    if (st && tx) { tx.textContent = d.text; st.hidden = !d.count; }
  };
  const openDrawer = async () => {
    if (!drawer) return false;
    try { const r = await fetch('/store/drawer', { credentials: 'same-origin' }); if (!r.ok) return false; panel.innerHTML = await r.text(); }
    catch { return false; }
    drawer.hidden = false; document.body.style.overflow = 'hidden';
    const c = $('[data-close]', panel); if (c) c.focus();
    return true;
  };
  const closeDrawer = () => { if (drawer) { drawer.hidden = true; document.body.style.overflow = ''; } };
  const post = async (url, id) => {
    const r = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'id=' + encodeURIComponent(id) });
    if (!r.ok) throw new Error('failed'); return r.json();
  };
  document.addEventListener('submit', async e => {
    const f = e.target;
    if (f.matches('[data-add]')) {
      if (f.querySelector('[name=go]')) return; // "Buy now" goes straight to the cart page
      e.preventDefault(); const b = f.querySelector('button'); if (b.disabled) return;
      const was = b.textContent; b.disabled = true; b.textContent = 'Adding...';
      try {
        const d = await post('/store/add', f.querySelector('[name=id]').value); update(d);
        $$(`[data-add] [name=id][value="${f.querySelector('[name=id]').value}"]`).forEach(i => { const bb = i.form.querySelector('button'); if (!i.form.querySelector('[name=go]')) { bb.textContent = 'In your cart'; bb.classList.add('added'); } });
        b.disabled = false; if (!(await openDrawer())) location.href = '/store/cart';
      } catch { b.disabled = false; b.textContent = was; f.submit(); }
    } else if (f.matches('[data-remove]') && panel && panel.contains(f)) {
      e.preventDefault(); const id = f.querySelector('[name=id]').value;
      try {
        const d = await post('/store/remove', id); update(d); await openDrawer();
        $$(`[data-add] [name=id][value="${id}"]`).forEach(i => { const bb = i.form.querySelector('button'); if (!i.form.querySelector('[name=go]')) { bb.textContent = 'Add to cart'; bb.classList.remove('added'); } });
      } catch { f.submit(); }
    }
  });
  document.addEventListener('click', async e => {
    const t = e.target.closest('[data-close],[data-open-cart],[data-cat-btn]');
    if (e.target === drawer || (t && t.matches('[data-close]'))) { e.preventDefault(); closeDrawer(); return; }
    if (!t) return;
    if (t.matches('[data-open-cart]')) { if (location.pathname === '/store/cart') return; e.preventDefault(); if (!(await openDrawer())) location.href = '/store/cart'; }
    if (t.matches('[data-cat-btn]')) { $$('[data-cat-btn]').forEach(b => b.classList.toggle('on', b === t)); filter(); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });
  const search = $('[data-search]');
  const filter = () => {
    const cat = ($('[data-cat-btn].on') || {}).dataset?.catBtn || '', words = (search?.value || '').toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    $$('#grid [data-cat]').forEach(c => { const ok = (!cat || c.dataset.cat === cat) && words.every(w => c.dataset.q.includes(w)); c.hidden = !ok; if (ok) shown++; });
    const none = $('[data-none]'); if (none) none.hidden = !!shown;
  };
  if (search) search.addEventListener('input', filter);
  try { $$('[data-tz]').forEach(i => { i.value = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; }); } catch {}
  // Coming back with the browser's Back button: show the latest count
  window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
})();
