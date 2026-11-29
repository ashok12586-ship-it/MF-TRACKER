import test from 'node:test';
import assert from 'node:assert/strict';
import { toTime, parseHistory, navOnOrAfter, periodReturn, xirr, sipFutureValue, validHolding } from '../js/calc.js';

const history = parseHistory([
  { date: '01-01-2026', nav: '121' }, { date: '01-01-2025', nav: '110' }, { date: '01-01-2024', nav: '100' },
]);

test('history is parsed oldest first', () => assert.deepEqual(history.map((p) => p.nav), [100, 110, 121]));
test('NAV lookup rolls forward and rejects out-of-range dates', () => {
  assert.equal(navOnOrAfter(history, toTime('2024-06-01')).nav, 110);
  assert.equal(navOnOrAfter(history, toTime('2023-01-01')), null);
  assert.equal(navOnOrAfter(history, toTime('2027-01-01')), null);
});
test('returns are absolute to 1 year and annualised beyond', () => {
  assert.ok(Math.abs(periodReturn(history, 12) - 10) < 1e-9);
  assert.ok(Math.abs(periodReturn(history, 24) - 10) < 1e-9);
  assert.equal(periodReturn(history, 60), null);
  assert.equal(periodReturn(history, 1), null);
});
test('xirr of 10% over 365 days', () => {
  const r = xirr([{ t: toTime('2025-01-01'), amount: -100 }, { t: toTime('2026-01-01'), amount: 110 }]);
  assert.ok(Math.abs(r - 10) < 1e-6);
});
test('SIP future value', () => {
  assert.equal(Math.round(sipFutureValue(5000, 12, 10).value), 1161695);
  assert.equal(sipFutureValue(1000, 0, 1).value, 12000);
});
test('invalid holdings are rejected', () => {
  assert.equal(validHolding({ id: 'a', code: 1, name: 'x', date: '2025-01-01', amount: -5, units: 1 }), false);
  assert.equal(validHolding(null), false);
});
