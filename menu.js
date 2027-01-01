// Three-dot menu at the top left, opening a side panel.
const el = (tag, props = {}, ...children) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...children);
  return n;
};
document.head.append(el('link', { rel: 'stylesheet', href: 'menu.css' }));

const drawer = el('dialog', { className: 'drawer' });
const who = el('p', { className: 'muted' });
drawer.append(el('div', { className: 'drawer-head' },
  el('img', { src: 'icon-192.png', alt: '' }),
  el('div', {}, el('strong', { textContent: 'Sainath MF Tracker' }), who)));

const heading = (text) => drawer.append(el('h3', { textContent: text }));
const item = (text, action, className = '') => {
  const b = el('button', { type: 'button', textContent: text, className });
  b.addEventListener('click', () => { drawer.close(); action(); });
  drawer.append(b);
};
const click = (selector) => () => document.querySelector(selector)?.click();
const goTab = (tab) => () => { click(`[data-tab="${tab}"]`)(); window.scrollTo(0, 0); };
const manage = (name) => () => [...document.querySelectorAll('.manage-row button')].find((b) => b.textContent === name)?.click();

heading('My account');
item('Home', goTab('home'));
item('My portfolio', goTab('portfolio'));
item('＋ Add my investment', click('#home .add-open'));
heading('Invest');
item('Explore funds', goTab('funds'));
item('SIP calculator', goTab('sip'));
item('Invest ↗', click('.sip-button'));
item('My folios ↗', click('.folio-button'));
item('Redeem', manage('Redeem'));
item('STP', manage('STP'));
item('SWP', manage('SWP'));
heading('Support');
item('WhatsApp Ashok', () => window.open('https://wa.me/919892692642', '_blank', 'noopener'));
item('★ Rate us', () => window.open('https://search.google.com/local/writereview?placeid=ChIJOe9rbi7J5zsRY3xQbh4MtBc', '_blank', 'noopener'));
item('Sign out', click('.sign-out'), 'drawer-out');
drawer.append(el('p', { className: 'muted', textContent: 'ASHOK PARMANAND NATHANI · ARN-8479 · AMFI-registered Mutual Fund Distributor' }));
document.body.append(drawer);

// Tapping outside the panel closes it.
drawer.addEventListener('click', (e) => { if (e.target === drawer && e.offsetX > drawer.clientWidth) drawer.close(); });

const dots = el('button', { type: 'button', className: 'dots', textContent: '⋮' });
dots.setAttribute('aria-label', 'Menu');
dots.addEventListener('click', () => {
  drawer.showModal();
  drawer.scrollTop = 0;
});
document.querySelector('header.topbar').prepend(dots);

// Show the signed-in email (kept by Firebase in the browser's database).
dots.addEventListener('click', async () => {
  try {
    const sdk = 'https://www.gstatic.com/firebasejs/13.5.1';
    const [{ getApps }, { getAuth }] = await Promise.all([import(`${sdk}/firebase-app.js`), import(`${sdk}/firebase-auth.js`)]);
    if (getApps().length) who.textContent = getAuth(getApps()[0]).currentUser?.email ?? '';
  } catch { /* leave the line empty */ }
});
