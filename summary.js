// Home card: current value and profit or loss of the investments saved on this device.
import { getFund } from './api.js';
import { position, validHolding } from './calc.js';

const inr = (n) => n.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const box = document.createElement('p');
document.getElementById('home-count').after(box);

const line = (text, big) => {
  const n = document.createElement(big ? 'strong' : 'span');
  n.textContent = text;
  n.style.display = 'block'; // set from script, which the page's security policy allows
  if (big) n.style.fontSize = '1.8rem';
  return n;
};

let run = 0;
async function show() {
  const id = ++run;
  let holdings = [];
  try { holdings = JSON.parse(localStorage.getItem('mf-tracker-holdings') ?? '[]').filter(validHolding); } catch { /* storage blocked */ }
  if (!holdings.length) { box.replaceChildren(); return; }
  box.replaceChildren(line('Loading current value…'));
  try {
    let invested = 0, value = 0, latest = 0;
    for (const h of holdings) {
      const { history } = await getFund(h.code);
      const own = position(h, history), last = history.at(-1);
      invested += own.invested;
      value += own.units * last.nav;
      latest = Math.max(latest, last.t);
    }
    if (id !== run) return;
    const gain = value - invested;
    const percent = invested ? ` (${Math.abs((gain / invested) * 100).toFixed(2)}%)` : '';
    const date = new Date(latest).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    box.replaceChildren(
      line('Current value'), line(inr(value), true), line(`Invested ${inr(invested)}`),
      line(`${gain >= 0 ? '▲ Profit' : '▼ Loss'} ${inr(Math.abs(gain))}${percent}`),
      line(`NAVs as published up to ${date}`));
  } catch {
    if (id === run) box.replaceChildren(line('Current value is not available right now. Please try again later.'));
  }
}

document.querySelector('[data-tab="home"]').addEventListener('click', show);
show();
