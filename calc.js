// Pure calculation helpers (no DOM), covered by tests/calc.test.js
const DAY = 86400000;
export const toTime = (iso) => Date.parse(iso + 'T00:00:00Z');

// API rows are { date: 'dd-mm-yyyy', nav: '12.34' }, newest first.
export function parseHistory(rows) {
  return rows
    .map(({ date, nav }) => {
      const [d, m, y] = date.split('-').map(Number);
      return { t: Date.UTC(y, m - 1, d), nav: Number(nav) };
    })
    .filter((p) => Number.isFinite(p.t) && p.nav > 0)
    .sort((a, b) => a.t - b.t);
}

// First NAV on or after the date. Returns null if none, or if the date precedes the fund.
export function navOnOrAfter(history, t) {
  if (!history.length || t < history[0].t) return null;
  return history.find((p) => p.t >= t) ?? null;
}

// Absolute % return up to 1 year, annualised (CAGR) beyond it.
export function periodReturn(history, months) {
  const end = history.at(-1);
  if (!end) return null;
  const target = new Date(end.t);
  target.setUTCMonth(target.getUTCMonth() - months);
  const start = history.findLast((p) => p.t <= target.getTime());
  // Reject stale start points left by gaps in the data.
  if (!start || target.getTime() - start.t > 15 * DAY) return null;
  const ratio = end.nav / start.nav;
  return (months > 12 ? ratio ** (12 / months) - 1 : ratio - 1) * 100;
}

// Annualised return for dated cash flows: negative = invested, positive = value.
export function xirr(flows) {
  if (!flows.some((f) => f.amount < 0) || !flows.some((f) => f.amount > 0)) return null;
  const t0 = Math.min(...flows.map((f) => f.t));
  const npv = (r) => flows.reduce((s, f) => s + f.amount / (1 + r) ** ((f.t - t0) / (365 * DAY)), 0);
  let lo = -0.9999, hi = 100;
  if (npv(lo) * npv(hi) > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (npv(lo) * npv(mid) <= 0) hi = mid; else lo = mid;
  }
  return ((lo + hi) / 2) * 100;
}

// SIP paid at the start of each month; monthly rate = annual rate / 12.
export function sipFutureValue(monthly, annualRate, years) {
  const n = Math.round(years * 12);
  const r = annualRate / 1200;
  const value = r === 0 ? monthly * n : monthly * (((1 + r) ** n - 1) / r) * (1 + r);
  return { invested: monthly * n, value, gain: value - monthly * n };
}

// Monthly SIP needed to reach a goal whose cost rises with inflation.
export function goalSip(costToday, years, inflation, annualRate) {
  const target = costToday * (1 + inflation / 100) ** years;
  const monthly = Math.ceil(target / sipFutureValue(1, annualRate, years).value);
  return { target, monthly, invested: monthly * Math.round(years * 12) };
}

// Monthly dates from start up to and including `until`. Short months use their last day.
export function sipDates(start, until) {
  const s = new Date(start), dates = [];
  for (let i = 0; ; i++) {
    const y = s.getUTCFullYear(), m = s.getUTCMonth() + i;
    const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const t = Date.UTC(y, m, Math.min(s.getUTCDate(), lastDay));
    if (!(t <= until)) return dates;
    dates.push(t);
  }
}

// Amount invested, units held and cash flows for a one-time entry or a monthly SIP.
// A SIP only counts instalments whose NAV has been published.
export function position(h, history) {
  return withdraw(h, history, bought(h, history));
}

// Takes withdrawals (h.out) from the oldest units first (FIFO).
// `invested` becomes the cost of the units still held; `gain` is the profit on units withdrawn.
function withdraw(h, history, own) {
  const lots = own.flows.map((f) => ({ t: f.t, units: f.units, price: -f.amount / f.units }));
  const flows = [...own.flows];
  let { units, invested } = own, received = 0, gain = 0;
  for (const w of [...(h.out ?? [])].sort((a, b) => a.date.localeCompare(b.date))) {
    const t = toTime(w.date);
    const nav = (navOnOrAfter(history, t) ?? history.at(-1)).nav;
    let left = w.units, cost = 0;
    for (const lot of lots) {
      if (lot.t > t || left <= 0) continue;
      const used = Math.min(lot.units, left);
      lot.units -= used;
      left -= used;
      cost += used * lot.price;
    }
    const sold = w.units - left;
    if (!(sold > 0)) continue;
    const amount = sold * nav;
    units -= sold;
    invested -= cost;
    received += amount;
    gain += amount - cost;
    flows.push({ t, amount, units: -sold, cost: -cost });
  }
  // Clear rounding leftovers after a full withdrawal.
  if (units < 0.0005) { units = 0; invested = 0; }
  return { invested, units, count: own.count, flows, received, gain };
}

// Units still held from purchases made on or before a date.
export function unitsOn(h, history, date) {
  const t = toTime(date);
  return position({ ...h, out: (h.out ?? []).filter((w) => w.date <= date) }, history).flows
    .filter((f) => f.t <= t).reduce((sum, f) => sum + f.units, 0);
}

function bought(h, history) {
  if (!h.sip) return { invested: h.amount, units: h.units, count: 1, flows: [{ t: toTime(h.date), amount: -h.amount, units: h.units }] };
  const latest = history.at(-1).t;
  const until = h.end ? Math.min(latest, toTime(h.end)) : latest;
  let units = 0;
  const flows = [];
  for (const t of sipDates(toTime(h.date), until)) {
    const point = navOnOrAfter(history, t);
    if (!point) continue;
    units += h.amount / point.nav;
    flows.push({ t, amount: -h.amount, units: h.amount / point.nav });
  }
  return { invested: h.amount * flows.length, units, count: flows.length, flows };
}

const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(toTime(s));

export function validHolding(h) {
  if (!(h && typeof h.id === 'string' && Number.isInteger(h.code) && h.code > 0 &&
    typeof h.name === 'string' && isDate(h.date) && Number.isFinite(h.amount) && h.amount > 0)) return false;
  if (h.out !== undefined && !(Array.isArray(h.out) && h.out.every((w) => w && isDate(w.date) && Number.isFinite(w.units) && w.units > 0))) return false;
  if (h.sip === true) return h.end === undefined || (isDate(h.end) && h.end >= h.date);
  return Number.isFinite(h.units) && h.units > 0;
}

// Invested amount and market value at the first investment, each month end and the latest NAV date.
// items: [{ history, flows }] where flows are the purchases returned by position().
export function portfolioSeries(items) {
  const bought = items.flatMap((i) => i.flows.map((f) => f.t));
  if (!bought.length) return [];
  const start = Math.min(...bought);
  const end = Math.max(...items.map((i) => i.history.at(-1).t));
  const dates = [start];
  const s = new Date(start);
  for (let m = 1; ; m++) {
    const t = Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + m, 0);
    if (t >= end) break;
    if (t > start) dates.push(t);
  }
  if (end > start) dates.push(end);
  return dates.map((t) => {
    let invested = 0, value = 0;
    for (const { history, flows } of items) {
      const nav = (history.findLast((p) => p.t <= t) ?? history[0]).nav;
      for (const f of flows) {
        if (f.t > t) continue;
        invested += f.cost ?? -f.amount;
        value += f.units * nav;
      }
    }
    return { t, invested, value };
  });
}

// --- Holdings upload (CSV) ---
export const CSV_HEADER = 'Scheme name,Purchase date,Amount invested,Units';

// Splits CSV (or tab separated) text into rows, honouring quoted fields.
export function parseCsv(text) {
  const clean = text.replace(/^﻿/, '');
  const sep = clean.split('\n')[0].includes('\t') ? '\t' : ',';
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (clean[i + 1] === '"') { field += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === sep) { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// Accepts yyyy-mm-dd, or day first: dd-mm-yyyy, dd/mm/yyyy, dd-Mon-yyyy. Returns yyyy-mm-dd or null.
export function parseDate(value) {
  const s = value.trim();
  let m, y, mo, d;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [, y, mo, d] = m;
  else if ((m = s.match(/^(\d{1,2})[-/ ](\d{1,2}|[A-Za-z]{3})[-/ ](\d{4})$/))) {
    [, d, mo, y] = m;
    if (Number.isNaN(Number(mo))) mo = MONTHS.indexOf(mo.toLowerCase()) + 1;
  } else return null;
  const date = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d)));
  if (date.getUTCMonth() !== Number(mo) - 1 || date.getUTCDate() !== Number(d)) return null;
  return date.toISOString().slice(0, 10);
}

const parseNumber = (value) => {
  const s = value.replace(/[₹,\s]/g, '');
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
};

// Reads the upload template. Bad lines are reported, never guessed.
export function readHoldings(text, today) {
  const [header = [], ...lines] = parseCsv(text);
  const tidy = (cells) => cells.map((c) => c.trim().toLowerCase()).join(',').replace(/,+$/, '');
  if (tidy(header) !== CSV_HEADER.toLowerCase()) return { rows: [], errors: [`The first line must be: ${CSV_HEADER}`] };
  const rows = [], errors = [];
  lines.forEach((cells, i) => {
    if (cells.every((c) => !c.trim())) return;
    const [name = '', rawDate = '', rawAmount = '', rawUnits = ''] = cells;
    const date = parseDate(rawDate), amount = parseNumber(rawAmount), units = parseNumber(rawUnits);
    const problem = !name.trim() ? 'scheme name is missing'
      : !date ? 'date must look like 05-06-2024'
      : date > today ? 'date is in the future'
      : !(amount > 0) ? 'amount must be a number above zero'
      : !(units > 0) ? 'units must be a number above zero' : '';
    if (problem) errors.push(`Line ${i + 2}: ${problem}.`);
    else rows.push({ name: name.trim(), date, amount, units });
  });
  return { rows, errors };
}

const words = (name) => name.toLowerCase().replace(/&/g, ' and ').split(/[^a-z0-9]+/)
  .filter((w) => w && w !== 'plan' && w !== 'option');

// Orders search results by likeness. `exact` is set only when one scheme matches the name fully.
export function rankSchemes(name, list) {
  const wanted = words(name), set = new Set(wanted);
  const score = (s) => {
    const own = new Set(words(s.schemeName));
    const shared = [...own].filter((w) => set.has(w)).length;
    return shared / (own.size + set.size - shared);
  };
  const same = list.filter((s) => words(s.schemeName).join(' ') === wanted.join(' '));
  return { matches: [...list].sort((a, b) => score(b) - score(a)), exact: same.length === 1 ? same[0] : null };
}
