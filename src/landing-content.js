// Everything the landing page SAYS lives here, so it can be changed without touching the code.
// A landing-page test version (Admin > Ads agent > Landing page) replaces only the headline, the line under it and the button.
export const CONTENT = {
  eyebrow: 'Free book by Kevin Ashwe',
  headline: '23 Signs Your Church Structure or System Is Broken',
  subhead: 'A free book for Pastors and Church leaders. Use it as a mirror to see what is quietly holding your Church back. Because what you cannot see, you cannot fix.',
  bulletsTitle: 'Does this sound like your Church?',
  bullets: [
    'The Church cannot run for two weeks without you.',
    'Leaders wait for your approval before they buy tissue paper.',
    'First time visitors come once and never come back.',
    'The same few people carry everything, and they are tired.',
    'Your best workers leave to serve in other Churches.',
  ],
  button: 'Send me the free book',
  // Shown in the form, under "It arrives in your email in a minute."
  bonus: 'Includes the Church Structure Scorecard: score your Church in 10 minutes on your phone, then let your leaders score it too.',
  coverAlt: 'Cover of the book "23 Signs Your Church Structure or System Is Broken" by Kevin Ashwe',

  // "Downloaded by over 10,000 ..." = this number (people who downloaded it through Facebook lead forms before this page existed)
  // plus everyone who has confirmed through this page since. Rounded down to the hundred.
  proofBase: 10000,
  proof: n => `Downloaded by over ${n} Pastors and local Churches across Africa, Europe, Asia and America`,

  // Shown under the button to visitors outside Europe (they do not get a tick box).
  note: brand => `Free. We email you the book, then practical letters on Church structure from ${brand}. Unsubscribe at any time.`,
  // Visitors in the EU, EEA, UK and Switzerland must tick this box (European privacy law).
  consent: brand => `I agree to receive emails from ${brand}. I can unsubscribe at any time.`,

  quotesTitle: 'What Church leaders say',
  quotes: [
    { text: 'Your teachings have encouraged me to examine my church structure and identify the skills I lack. With the materials provided, I have been able to improve myself and train my ministers effectively.', who: 'Bishop Felix Young, General Overseer', where: 'Greenfield Ministry, Nigeria' },
    { text: 'I\'ve been looking for these materials for many years and I never found them until I met you. Thank you so much sir for allowing God to use you for the equipping of the Body of Christ.', who: 'Apostle Thabo Tukela', where: 'South Africa' },
    { text: 'Words cannot tell how much you are molding me and our Church through the Material.', who: 'Prophet Aminaba Solomon', where: 'Ghana' },
    { text: 'Your manual gave language to silent burdens, clarity to hidden dysfunctions, and courage to confront what has long been tolerated.', who: 'Rev. Elisha Nehemiah', where: 'Hope Assembly, KAG Church, Kenya' },
    { text: 'Out of all the conferences I\'ve attended and books I\'ve purchased, nobody has ever shared the things like what I\'ve received from you.', who: 'Rev T C', where: 'United States' },
    { text: 'Some materials can only be fully valued when you have personally experienced the problems they were designed to solve.', who: 'Pst Caleb T', where: 'Ireland' },
    { text: 'God sent you to me and our church specifically. We are so grateful.', who: 'Pst Okopi', where: 'Nigeria' },
  ],

  insideTitle: 'What you will find inside',
  insideIntro: 'Each sign shows what it looks like in a real Church, what it reveals and what it costs. Read it with your leaders and mark the ones you see.',
  inside: [
    ['Leadership and delegation', 'Why the Church stops when the Pastor is away, and why leaders wait for permission.'],
    ['Workers and volunteers', 'Why the same few people carry everything, and why your best workers leave.'],
    ['Visitors and new members', 'Why first time visitors do not return, and why new members never settle in.'],
    ['Money and records', 'Why finances feel unclear, and why nothing important is written down.'],
    ['Meetings, conflict and crises', 'Why meetings decide nothing, conflicts drag on and every crisis is handled on the spot.'],
    ['Planning and succession', 'Why growth stops, there is no calendar for the year and no one is being prepared to lead next.'],
    ['The Church Structure Scorecard', 'Score your Church on all 23 signs in 10 minutes, see where to start, and compare your answers with your leaders.'],
  ],

  faqTitle: 'Questions Pastors ask',
  faq: [
    ['Is it really free?', 'Yes. 23 Signs Your Church Structure or System Is Broken is FREE.'],
    ['How do I get it?', 'Fill in the form. We email you a link. Click it and the book opens on your phone or computer, ready to read or save.'],
    ['Who is it for?', 'Pastors, Bishops, ministers and department heads in Churches of any size, new or old.'],
    ['What happens after I sign up?', 'You get the book right away. Then, for two months, short practical letters on Church structure, workers and growth. You can unsubscribe at any time.'],
    ['Will you share my email?', 'No. We never sell or share it. Every email has a link to unsubscribe in one click.'],
  ],

  aboutTitle: 'About Kevin Ashwe',
  about: 'Kevin Ashwe is a senior Pastor in Abuja, Nigeria. He is the Director of The School of the Local Church and Church Workers Academy. He is known for training Church leaders and workers, and for his passion to see efficient, effective and vibrant local Churches. His training resource materials are used in Bible Colleges, local Churches and Pastors conferences across Africa, Europe, Asia and America.',
  closing: 'Find out which of the 23 signs are showing up in your Church.',
};
