// Scrolling strip of latest published NAVs: one Flexi Cap scheme (Regular, Growth) per fund house.
import { searchFunds, getFund } from './api.js';

const HOUSES = ['Tata', 'ICICI Prudential', 'Bajaj Finserv', 'Aditya Birla Sun Life', 'Nippon India', 'HDFC', 'DSP'];

const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};

async function load(house) {
  const list = await searchFunds(`${house} flexi cap`);
  const scheme = list.find(({ schemeName: s }) => s.toLowerCase().startsWith(house.toLowerCase())
    && /flexi ?cap/i.test(s) && /growth/i.test(s) && !/direct|idcw|dividend|bonus/i.test(s));
  if (!scheme) return null;
  const { history } = await getFund(scheme.schemeCode);
  const last = history.at(-1), prev = history.at(-2);
  // Leave out closed or stale schemes.
  if (!prev || Date.now() - last.t > 15 * 86400000) return null;
  return { house, nav: last.nav, t: last.t, change: (last.nav / prev.nav - 1) * 100 };
}

function item(f) {
  const date = new Date(f.t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const box = el('span', '', 'tick');
  box.append(el('b', `${f.house} Flexi Cap`), ` ₹${f.nav.toFixed(2)} `,
    el('span', `${f.change >= 0 ? '▲' : '▼'} ${Math.abs(f.change).toFixed(2)}%`, f.change >= 0 ? 'up' : 'down'),
    el('small', ` ${date}`));
  return box;
}

const css = el('link');
css.rel = 'stylesheet';
css.href = 'ticker.css';
document.head.append(css);

const results = await Promise.allSettled(HOUSES.map(load));
const funds = results.map((r) => r.value).filter(Boolean);
if (funds.length) {
  const track = el('div', '', 'track');
  // The list appears twice so that the scroll loops without a gap.
  const copy = el('div', '', 'group');
  copy.setAttribute('aria-hidden', 'true');
  const group = el('div', '', 'group');
  group.append(...funds.map(item));
  copy.append(...funds.map(item));
  track.append(group, copy);
  const strip = el('div', '', 'ticker');
  strip.tabIndex = 0;
  strip.append(track);
  const note = el('p', 'Latest published NAV (updated daily, not live). Regular plan, Growth. Not a recommendation.', 'muted');
  document.getElementById('home').prepend(strip, note);
}
