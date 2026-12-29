// Redeem / STP / SWP: the transaction happens on the registrar's site; this only guides the customer.
const PHONE = '919892692642';
const ACTIONS = {
  Redeem: 'Withdraw money from a fund.',
  STP: 'Move money at set intervals from one scheme to another in the same fund house.',
  SWP: 'Withdraw a set amount at set intervals.',
};

const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
const link = (text, href) => {
  const a = el('a', text);
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
};

const css = el('link');
css.rel = 'stylesheet';
css.href = 'manage.css';
document.head.append(css);

const dialog = el('dialog', '', 'manage');
const title = el('h2'), about = el('p'), help = link('Ask Ashok on WhatsApp', '#'), close = el('button', 'Close');
close.type = 'button';
close.addEventListener('click', () => dialog.close());
dialog.append(title, about,
  link('Do it on myCAMS (CAMS funds)', 'https://mycams.camsonline.com/'),
  link('Do it on KFintech (e.g. Nippon India)', 'https://mfs.kfintech.com/mfsalternative/Home/Login'),
  help,
  el('p', 'Exit load and tax may apply. Mutual Fund investments are subject to market risks. Never share your PAN, password or OTP with anyone.', 'muted'),
  close);
document.body.append(dialog);

const row = el('div', '', 'manage-row');
for (const [name, text] of Object.entries(ACTIONS)) {
  const b = el('button', name);
  b.type = 'button';
  b.addEventListener('click', () => {
    title.textContent = name;
    about.textContent = text;
    help.href = `https://wa.me/${PHONE}?text=${encodeURIComponent(`Hello Ashok, I need help with ${name}.`)}`;
    dialog.showModal();
  });
  row.append(b);
}
const box = el('div');
box.append(el('h2', 'Manage investments'), row);
document.querySelector('#home .actions').nextElementSibling.after(box);
