import { searchFunds, getFund } from './api.js';
import { drawChart, drawGrowth, drawAllocation, fmtDate } from './chart.js';
import { toTime, navOnOrAfter, periodReturn, xirr, sipFutureValue, goalSip, position, unitsOn, portfolioSeries, validHolding, CSV_HEADER, readHoldings, rankSchemes } from './calc.js';

const $ = (id) => document.getElementById(id);
const KEY = 'mf-tracker-holdings';
const inr = (n) => n.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const pct = (n) => `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;
let current = null;       // fund shown on the Funds tab
let selection = 0;        // ignores out-of-order responses
let holdings = load();

function load() {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]').filter(validHolding); } catch { return []; }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(holdings)); return true; }
  catch { $('portfolio-status').textContent = 'This browser blocked saving. Export a backup before closing.'; return false; }
}
function node(tag, text, cls) {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
function stat(label, value, signed) {
  const box = node('div', undefined, 'stat');
  box.append(node('small', label), node('b', value, signed === undefined ? '' : signed >= 0 ? 'up' : 'down'));
  return box;
}

// Tabs
document.querySelectorAll('[data-tab]').forEach((btn) => btn.addEventListener('click', () => {
  document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b === btn));
  document.querySelectorAll('.tab').forEach((s) => { s.hidden = s.id !== btn.dataset.tab; });
  if (btn.dataset.tab === 'portfolio') renderPortfolio();
}));

// Search
let searchId = 0;
$('search-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = ++searchId;
  $('search-status').textContent = 'Searching…';
  $('results').replaceChildren();
  try {
    const list = await searchFunds($('query').value.trim());
    if (id !== searchId) return;
    $('search-status').textContent = list.length ? `${list.length} schemes found. Check Direct/Regular and Growth/IDCW before choosing.` : 'No schemes found.';
    $('results').replaceChildren(...list.slice(0, 100).map((f) => {
      const li = node('li'), b = node('button', f.schemeName);
      b.addEventListener('click', () => showFund(f.schemeCode));
      li.append(b);
      return li;
    }));
  } catch (err) {
    if (id === searchId) $('search-status').textContent = `Search failed: ${err.message}`;
  }
});

async function showFund(code) {
  const id = ++selection;
  current = null;
  $('fund').hidden = true;
  $('search-status').textContent = 'Loading fund…';
  try {
    const fund = await getFund(code);
    if (id !== selection) return;
    current = { code: Number(code), ...fund };
    const { meta, history } = fund, last = history.at(-1);
    $('search-status').textContent = '';
    $('add-status').textContent = '';
    $('fund').hidden = false;
    $('fund-name').textContent = meta.scheme_name ?? `Scheme ${code}`;
    $('fund-meta').textContent = [meta.fund_house, meta.scheme_category].filter(Boolean).join(' · ');
    $('fund-nav').textContent = `₹${last.nav.toFixed(4)}`;
    $('fund-date').textContent = `NAV on ${fmtDate(last.t)}`;
    $('returns').replaceChildren(...[[1, '1M'], [6, '6M'], [12, '1Y'], [36, '3Y p.a.'], [60, '5Y p.a.']].map(([m, label]) => {
      const r = periodReturn(history, m);
      return stat(label, r === null ? '—' : pct(r), r ?? undefined);
    }));
    $('add-date').max = new Date(last.t).toISOString().slice(0, 10);
    $('add-date').min = new Date(history[0].t).toISOString().slice(0, 10);
    setRange(12);
    $('fund').scrollIntoView({ behavior: 'smooth' });
  } catch (err) {
    if (id === selection) $('search-status').textContent = `Could not load fund: ${err.message}`;
  }
}

const RANGES = [[1, '1M'], [6, '6M'], [12, '1Y'], [36, '3Y'], [60, '5Y'], [0, 'All']];
$('ranges').append(...RANGES.map(([months, label]) => {
  const b = node('button', label);
  b.type = 'button';
  b.dataset.months = months;
  b.addEventListener('click', () => setRange(months));
  return b;
}));
function setRange(months) {
  for (const b of $('ranges').children) b.classList.toggle('active', Number(b.dataset.months) === months);
  const from = new Date(current.history.at(-1).t);
  from.setUTCMonth(from.getUTCMonth() - months);
  drawChart($('chart'), $('chart-readout'), months ? current.history.filter((p) => p.t >= from.getTime()) : current.history);
}

function syncAddForm() {
  const sip = $('add-type').value === 'sip';
  $('add-date-label').textContent = sip ? 'First instalment date' : 'Investment date';
  $('add-amount-label').textContent = sip ? 'Monthly amount (₹)' : 'Amount (₹)';
  $('add-end-box').hidden = !sip;
  $('add-units-box').hidden = sip;
}
$('add-type').addEventListener('change', syncAddForm);

$('add-form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!current) return;
  const date = $('add-date').value, amount = Number($('add-amount').value);
  const point = navOnOrAfter(current.history, toTime(date));
  if (!point) { $('add-status').textContent = 'No NAV is available for that date.'; return; }
  const sip = $('add-type').value === 'sip';
  const entered = sip ? 0 : Number($('add-units').value);
  const end = sip ? $('add-end').value : '';
  if (end && end < date) { $('add-status').textContent = 'The last instalment cannot be before the first.'; return; }
  const holding = {
    id: crypto.randomUUID(), code: current.code, name: current.meta.scheme_name ?? `Scheme ${current.code}`, date, amount,
    ...(sip ? { sip: true, ...(end && { end }) } : { units: entered || amount / point.nav }),
  };
  if (!validHolding(holding)) { $('add-status').textContent = 'Check the date and amount.'; return; }
  holdings.push(holding);
  const saved = save();
  const result = position(holding, current.history);
  const message = sip
    ? `Added SIP: ${result.count} instalment${result.count === 1 ? '' : 's'} so far, ${inr(result.invested)} invested, about ${result.units.toFixed(3)} units.`
    : `Added ${holding.units.toFixed(3)} units${entered ? '' : ` (estimated at NAV ₹${point.nav.toFixed(4)} on ${fmtDate(point.t)})`}.`;
  $('add-status').textContent = `${message}${saved ? '' : ' Not saved: browser storage is blocked.'}`;
  e.target.reset();
  syncAddForm();
});

// Portfolio
let renderId = 0;
async function renderPortfolio({ fresh = false } = {}) {
  const id = ++renderId;
  $('share').hidden = true; // until the figures below are complete
  $('portfolio-status').textContent = holdings.length ? 'Loading latest NAVs…' : 'No investments yet. Add one from the Funds tab.';
  const codes = [...new Set(holdings.map((h) => h.code))];
  const results = await Promise.allSettled(codes.map((c) => getFund(c, { fresh })));
  if (id !== renderId) return;
  const histories = new Map(codes.map((c, i) => [c, results[i].value?.history]));
  let invested = 0, value = 0, booked = 0, withdrawn = false, complete = true;
  const flows = [], items = [], funds = new Map();
  $('holdings').replaceChildren(...holdings.map((h) => {
    const history = histories.get(h.code), p = history?.at(-1);
    const own = history ? position(h, history) : null;
    const worth = p ? own.units * p.nav : null;
    if (p) {
      invested += own.invested;
      value += worth;
      booked += own.gain;
      if (h.out?.length) withdrawn = true;
      flows.push(...own.flows, { t: p.t, amount: worth });
      items.push({ history, flows: own.flows });
      funds.set(h.code, { name: h.name, value: (funds.get(h.code)?.value ?? 0) + worth });
    } else complete = false;
    const tr = node('tr');
    const gain = p ? worth - own.invested : null;
    let when = fmtDate(toTime(h.date));
    if (h.sip) when = `SIP ${inr(h.amount)}/month from ${when}${h.end ? ` to ${fmtDate(toTime(h.end))}` : ''}${own ? ` (${own.count} instalments)` : ''}`;
    tr.append(node('td', h.name), node('td', when), node('td', own ? inr(own.invested) : h.sip ? '—' : inr(h.amount)),
      node('td', own ? own.units.toFixed(3) : h.sip ? '—' : h.units.toFixed(3)),
      node('td', p ? inr(worth) : '—'),
      node('td', p && own.invested ? `${inr(gain)} (${pct((gain / own.invested) * 100)})` : '—', p ? (gain >= 0 ? 'up' : 'down') : ''));
    if (h.out?.length && own) {
      tr.children[1].append(node('small', ` Withdrawn ${inr(own.received)}`));
    }
    const del = node('button', 'Remove');
    del.addEventListener('click', () => {
      if (!confirm(`Remove this investment in ${h.name}?`)) return;
      holdings = holdings.filter((x) => x.id !== h.id);
      save();
      renderPortfolio();
    });
    const cell = node('td');
    if (h.sip && !h.end) {
      const stop = node('button', 'Stop SIP');
      stop.addEventListener('click', () => {
        const today = new Date().toLocaleDateString('en-CA'); // local yyyy-mm-dd
        if (!confirm(`Stop this SIP? Instalments up to today stay in your portfolio.`)) return;
        h.end = today < h.date ? h.date : today;
        save();
        renderPortfolio();
      });
      cell.append(stop, ' ');
    }
    if (history && own.units > 0) {
      const out = node('button', 'Withdraw');
      out.addEventListener('click', () => askWithdrawal(h, history));
      cell.append(out, ' ');
    }
    if (h.out?.length) {
      const undo = node('button', 'Undo withdrawal');
      undo.addEventListener('click', () => {
        const last = h.out.at(-1);
        if (!confirm(`Undo the withdrawal of ${last.units.toFixed(3)} units on ${fmtDate(toTime(last.date))}?`)) return;
        h.out = h.out.slice(0, -1);
        save();
        renderPortfolio();
      });
      cell.append(undo, ' ');
    }
    cell.append(del); tr.append(cell);
    return tr;
  }));
  // Graphs need every fund's NAV, otherwise they would understate the portfolio.
  $('graphs').hidden = !(complete && value > 0);
  if (!$('graphs').hidden) {
    drawGrowth($('growth'), $('growth-readout'), portfolioSeries(items));
    drawAllocation($('allocation'), [...funds.values()]);
  }
  // XIRR is only shown once the oldest investment is at least a year old.
  const times = flows.map((f) => f.t);
  const longEnough = times.length && Math.max(...times) - Math.min(...times) >= 365 * 86400000;
  const rate = complete && longEnough ? xirr(flows) : null;
  const gain = value - invested;
  $('summary').replaceChildren(
    stat('Invested', complete ? inr(invested) : '—'),
    stat('Current value', complete ? inr(value) : '—'),
    stat('Gain', complete && invested ? `${inr(gain)} (${pct((gain / invested) * 100)})` : '—', complete && invested ? gain : undefined),
    stat('XIRR (1 year+)', rate === null ? '—' : pct(rate), rate ?? undefined));
  if (complete && withdrawn) $('summary').append(stat('Profit on withdrawals', inr(booked), booked));
  // The customer sees the message in WhatsApp and presses send there.
  if (complete && value > 0) {
    const asOn = Math.max(...items.map((i) => i.history.at(-1).t));
    shareText = [
      'Hello Ashok, here is my mutual fund portfolio.',
      '',
      ...[...funds.values()].filter((f) => f.value > 0.5).map((f) => `• ${f.name}: ${inr(f.value)}`),
      '',
      `Invested: ${inr(invested)}`,
      `Current value: ${inr(value)}`,
      `Gain: ${inr(gain)}${invested ? ` (${pct((gain / invested) * 100)})` : ''}`,
      `NAVs as published up to ${fmtDate(asOn)}`,
    ].join('\n');
    $('share').hidden = false;
  }
  if (holdings.length) $('portfolio-status').textContent = complete ? '' : 'Some NAVs could not be loaded, so totals are hidden. Try Refresh.';
}
// Record a redemption, switch, STP or SWP that was already done with the fund house.
// Nothing is bought or sold here.
function askWithdrawal(h, history) {
  const dialog = node('dialog', undefined, 'manage');
  const form = node('form');
  const field = (text, type) => {
    const label = node('label', text), input = node('input');
    input.type = type;
    label.append(input);
    form.append(label);
    return input;
  };
  form.append(node('h2', 'Record a withdrawal'), node('p', h.name),
    node('p', 'Use this after a redemption, switch, STP or SWP. It only updates your records. For a switch or STP, also add the new fund.', 'muted'));
  const date = field('Withdrawal date', 'date'), units = field('Units (from your statement)', 'number');
  const amount = field('Or amount in ₹ (units are then estimated)', 'number');
  date.required = true;
  date.min = h.date;
  date.max = new Date().toLocaleDateString('en-CA');
  date.value = date.max;
  units.min = amount.min = 0;
  units.step = amount.step = 'any';
  const all = node('button', 'All units'), ok = node('button', 'Save', 'primary'), cancel = node('button', 'Cancel');
  const status = node('p');
  status.setAttribute('role', 'status');
  all.type = cancel.type = 'button';
  all.addEventListener('click', () => { units.value = Math.max(0, unitsOn(h, history, date.value)).toFixed(3); amount.value = ''; });
  cancel.addEventListener('click', () => dialog.close());
  form.append(all, ' ', ok, ' ', cancel, status);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const nav = (navOnOrAfter(history, toTime(date.value)) ?? history.at(-1)).nav;
    const held = unitsOn(h, history, date.value);
    let sold = Number(units.value) || Number(amount.value) / nav;
    if (!(sold > 0)) { status.textContent = 'Enter the units or the amount.'; return; }
    if (sold > held + 0.001) { status.textContent = `You held only ${Math.max(0, held).toFixed(3)} units on that date.`; return; }
    sold = Math.min(sold, held);
    // A later withdrawal must still have enough units after this one.
    const next = [...(h.out ?? []), { date: date.value, units: sold }];
    const total = (list) => list.reduce((sum, w) => sum + w.units, 0);
    const after = position({ ...h, out: next }, history).flows.filter((f) => f.units < 0).reduce((sum, f) => sum - f.units, 0);
    if (after < total(next) - 0.001) { status.textContent = 'This is more than you held, counting your later withdrawals.'; return; }
    h.out = next;
    save();
    dialog.close();
    renderPortfolio();
  });
  dialog.append(form);
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

let shareText = '';
$('share').addEventListener('click', () => {
  window.open(`https://wa.me/919892692642?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener');
});

$('refresh').addEventListener('click', () => renderPortfolio({ fresh: true }));

$('export').addEventListener('click', () => {
  const a = node('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(holdings, null, 2)], { type: 'application/json' }));
  a.download = 'mf-portfolio-backup.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

$('import').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data) || !data.every(validHolding)) throw new Error('not a valid backup file');
    if (holdings.length && !confirm('Replace your current portfolio with this backup?')) return;
    holdings = data;
    save();
    await renderPortfolio();
  } catch (err) {
    $('portfolio-status').textContent = `Import failed: ${err.message}`;
  } finally {
    e.target.value = '';
  }
});

// Upload holdings from a CSV file. The file is read in this browser and is not uploaded anywhere;
// only scheme names are sent to the data service to find matches.
function download(name, text, type) {
  const a = node('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$('template').addEventListener('click', () => download('holdings-template.csv', `\uFEFF${CSV_HEADER}\r\n`, 'text/csv'));

async function findSchemes(name) {
  const base = name.split(/\s-\s|\(/)[0].trim().split(/\s+/);
  for (let n = base.length; n >= Math.min(2, base.length); n--) {
    const list = await searchFunds(base.slice(0, n).join(' '));
    if (list.length) return rankSchemes(name, list);
  }
  return { matches: [], exact: null };
}

let pending = [], uploadId = 0;
$('csv').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const id = ++uploadId;
  pending = [];
  $('matches').replaceChildren();
  $('csv-add').hidden = true;
  try {
    const { rows, errors } = readHoldings(await file.text(), new Date().toLocaleDateString('en-CA'));
    if (rows.length > 100) throw new Error('please upload 100 lines or fewer at a time');
    const found = new Map(), items = [];
    let failed = 0;
    for (const [i, row] of rows.entries()) {
      $('csv-status').textContent = `Finding scheme ${i + 1} of ${rows.length}…`;
      try {
        if (!found.has(row.name)) found.set(row.name, await findSchemes(row.name));
      } catch { failed++; }
      if (id !== uploadId) return;
      const { matches = [], exact = null } = found.get(row.name) ?? {};
      const select = node('select');
      select.append(new Option(matches.length ? 'Choose the scheme (skipped if not chosen)' : 'No scheme found: this line will be skipped', ''));
      const options = exact ? [exact, ...matches.filter((m) => m !== exact)] : matches;
      for (const m of options.slice(0, 30)) select.append(new Option(m.schemeName, m.schemeCode));
      if (exact) select.value = exact.schemeCode;
      const label = node('label', `${row.name} · ${fmtDate(toTime(row.date))} · ${inr(row.amount)} · ${row.units} units`);
      label.append(select);
      const wrap = node('div', undefined, 'row');
      label.className = 'grow';
      wrap.append(label);
      $('matches').append(wrap);
      items.push({ row, select });
    }
    pending = items;
    $('csv-add').hidden = !items.length;
    $('csv-status').textContent = [
      items.length ? `Check the scheme chosen on each of the ${items.length} lines, then add them.` : 'No usable lines found.',
      failed ? `${failed} search(es) failed; upload the file again to retry.` : '', ...errors,
    ].filter(Boolean).join(' ');
  } catch (err) {
    $('csv-status').textContent = `Upload failed: ${err.message}`;
  } finally {
    e.target.value = '';
  }
});

$('csv-add').addEventListener('click', async () => {
  const before = [...holdings];
  let added = 0, repeated = 0, skipped = 0;
  for (const { row, select } of pending) {
    if (!select.value) { skipped++; continue; }
    const holding = {
      id: crypto.randomUUID(), code: Number(select.value), name: select.selectedOptions[0].textContent,
      date: row.date, amount: row.amount, units: row.units,
    };
    if (before.some((h) => !h.sip && ['code', 'date', 'amount', 'units'].every((k) => h[k] === holding[k]))) repeated++;
    else if (validHolding(holding)) { holdings.push(holding); added++; }
    else skipped++;
  }
  if (!added && !repeated) { $('csv-status').textContent = 'Choose a scheme for at least one line.'; return; }
  const saved = save();
  pending = [];
  $('matches').replaceChildren();
  $('csv-add').hidden = true;
  $('csv-status').textContent = `Added ${added}. Already in portfolio: ${repeated}. Skipped: ${skipped}.${saved ? '' : ' Not saved: browser storage is blocked.'}`;
  await renderPortfolio();
});

// SIP calculator
$('sip-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const r = sipFutureValue(Number($('sip-amount').value), Number($('sip-rate').value), Number($('sip-years').value));
  $('sip-result').replaceChildren(stat('Invested', inr(r.invested)), stat('Estimated gain', inr(r.gain)), stat('Estimated value', inr(r.value)));
});
$('sip-form').requestSubmit();

// Goal calculator
let goalText = '';
$('goal-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const cost = Number($('goal-amount').value), years = Number($('goal-years').value);
  const r = goalSip(cost, years, Number($('goal-inflation').value), Number($('goal-rate').value));
  $('goal-result').replaceChildren(stat('Cost after price rise', inr(r.target)), stat('Monthly SIP needed', inr(r.monthly)), stat('You would invest', inr(r.invested)));
  goalText = `Hello Ashok, I want to plan for a goal: ${$('goal-name').value}. Cost today ${inr(cost)}, in ${years} years. The calculator shows a monthly SIP of ${inr(r.monthly)}. Please guide me.`;
});
$('goal-form').requestSubmit();
// An answer is shown only for the figures now in the form.
$('goal-form').addEventListener('input', () => { goalText = ''; $('goal-result').replaceChildren(); });
$('goal-ask').addEventListener('click', () => {
  if (!goalText) $('goal-form').requestSubmit();
  if (goalText) window.open(`https://wa.me/919892692642?text=${encodeURIComponent(goalText)}`, '_blank', 'noopener');
});
