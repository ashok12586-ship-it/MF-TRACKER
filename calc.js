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

export function validHolding(h) {
  return !!h && typeof h.id === 'string' && Number.isInteger(h.code) && h.code > 0 &&
    typeof h.name === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(h.date) &&
    Number.isFinite(h.amount) && h.amount > 0 && Number.isFinite(h.units) && h.units > 0;
}
