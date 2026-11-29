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
        invested -= f.amount;
        value += f.units * nav;
      }
    }
    return { t, invested, value };
  });
}
