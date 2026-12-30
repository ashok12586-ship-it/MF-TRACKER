// "Add my investment": one simple form for the customer's existing holdings. Saved on this device only.
import { searchFunds, getFund } from './api.js';
import { toTime, navOnOrAfter, validHolding } from './calc.js';

const KEY = 'mf-tracker-holdings';
const el = (tag, props = {}, ...children) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...children);
  return n;
};
const field = (text, control) => el('label', {}, text, control);

document.head.append(el('link', { rel: 'stylesheet', href: 'add.css' }));

// Names as they begin in scheme names.
const HOUSES = ['360 ONE', 'Abakkus', 'Aditya Birla Sun Life', 'Angel One', 'Axis', 'Bajaj Finserv', 'Bandhan',
  'Bank of India', 'Baroda BNP Paribas', 'Canara Robeco', 'Capitalmind', 'Choice', 'DSP', 'Edelweiss', 'Franklin',
  'Groww', 'HDFC', 'Helios', 'HSBC', 'ICICI Prudential', 'Invesco India', 'ITI', 'Jio BlackRock', 'JM', 'Kotak', 'LIC',
  'Mahindra Manulife', 'Mirae Asset', 'Motilal Oswal', 'Navi', 'Nippon India', 'NJ', 'Old Bridge', 'PGIM India',
  'Parag Parikh', 'quant', 'Quantum', 'Samco', 'SBI', 'Shriram', 'Sundaram', 'Tata', 'Taurus', 'Trust', 'Unifi',
  'Union', 'UTI', 'WhiteOak Capital', 'Zerodha'];
const house = el('select', {}, new Option('All fund houses', ''), ...HOUSES.map((h) => new Option(h, h)));
const name = el('input', { type: 'search', placeholder: 'e.g. flexi cap' });
const find = el('button', { type: 'button', textContent: 'Find fund' });
const scheme = el('select', { required: true }, new Option('First type the name and tap Find fund', ''));
const type = el('select', {}, new Option('One-time', 'once'), new Option('Monthly SIP', 'sip'));
const date = el('input', { type: 'date', required: true, max: new Date().toLocaleDateString('en-CA') });
const amount = el('input', { type: 'number', required: true, min: '1', step: 'any' });
const units = el('input', { type: 'number', min: '0.001', step: 'any', placeholder: 'from statement' });
const unitsBox = field('Units (optional)', units);
const dateText = document.createTextNode('Date of investment'), amountText = document.createTextNode('Amount (₹)');
const status = el('p', { role: 'status' });
const save = el('button', { type: 'submit', className: 'primary', textContent: 'Save investment' });
const close = el('button', { type: 'button', textContent: 'Close' });

const form = el('form', {},
  el('h2', { textContent: 'Add my investment' }),
  field('Fund house', house), field('Fund name', name), find,
  field('Choose the exact scheme (Regular/Direct, Growth/IDCW)', scheme),
  field('Type', type), el('label', {}, dateText, date), el('label', {}, amountText, amount), unitsBox,
  status, save, close,
  el('p', { className: 'muted', textContent: 'Saved only on this phone. Do not enter PAN or passwords.' }));
const dialog = el('dialog', { className: 'add' }, form);
document.body.append(dialog);

let searchId = 0;
async function search() {
  const words = name.value.trim();
  const query = `${house.value} ${words}`.trim();
  if (!house.value && query.length < 3) { status.textContent = 'Choose a fund house or type at least 3 letters.'; return; }
  const id = ++searchId;
  status.textContent = 'Searching…';
  try {
    let list = await searchFunds(query);
    // If nothing matches, search the fund house alone and match the typed words here.
    if (!list.length && house.value && words) {
      const wanted = words.toLowerCase().split(/\s+/);
      list = (await searchFunds(house.value)).filter((f) => wanted.every((w) => f.schemeName.toLowerCase().includes(w)));
    }
    if (id !== searchId) return;
    scheme.replaceChildren(new Option(list.length ? 'Choose your scheme' : 'No scheme found', ''),
      ...list.map((f) => new Option(f.schemeName, f.schemeCode)));
    status.textContent = list.length ? `${list.length} schemes found. Choose yours below.` : 'No scheme found. Try fewer words.';
  } catch {
    if (id === searchId) status.textContent = 'Search failed. Please try again.';
  }
}
find.addEventListener('click', search);
name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); search(); } });
type.addEventListener('change', () => {
  const sip = type.value === 'sip';
  dateText.textContent = sip ? 'First instalment date' : 'Date of investment';
  amountText.textContent = sip ? 'Monthly amount (₹)' : 'Amount (₹)';
  unitsBox.hidden = sip;
});
close.addEventListener('click', () => dialog.close());

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  save.disabled = true;
  status.textContent = 'Saving…';
  try {
    const { history } = await getFund(Number(scheme.value));
    const point = navOnOrAfter(history, toTime(date.value));
    // Refuse dates before the scheme's first NAV, which would give wrong units.
    if (!point || toTime(date.value) < history[0].t) throw new Error('No NAV is available for that date.');
    const sip = type.value === 'sip';
    const holding = {
      id: crypto.randomUUID(), code: Number(scheme.value), name: scheme.selectedOptions[0].textContent,
      date: date.value, amount: Number(amount.value),
      ...(sip ? { sip: true } : { units: Number(units.value) || Number(amount.value) / point.nav }),
    };
    if (!validHolding(holding)) throw new Error('Check the date and amount.');
    const holdings = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    localStorage.setItem(KEY, JSON.stringify([...holdings, holding]));
    status.textContent = 'Saved.';
    location.reload(); // so that every screen reads the new list
  } catch (err) {
    status.textContent = `Not saved: ${err.message}`;
    save.disabled = false;
  }
});

const openButton = () => {
  const b = el('button', { type: 'button', className: 'add-open', textContent: '＋ Add my investment' });
  b.addEventListener('click', () => { status.textContent = ''; dialog.showModal(); });
  return b;
};
document.querySelector('#home .hero').after(openButton());
document.getElementById('portfolio').prepend(openButton());
