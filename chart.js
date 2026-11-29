const NS = 'http://www.w3.org/2000/svg';
const H = 260, L = 64, R = 12, T = 10, B = 28;
export const fmtDate = (t) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

function el(tag, attrs, text) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

export function drawChart(box, readout, points) {
  box.replaceChildren();
  readout.textContent = '';
  if (points.length < 2) { box.textContent = 'Not enough data for a chart.'; return; }
  const W = Math.max(box.clientWidth, 280); // draw at real width so labels stay readable
  const navs = points.map((p) => p.nav);
  let min = Math.min(...navs), max = Math.max(...navs);
  if (min === max) { min -= 1; max += 1; }
  const t0 = points[0].t, t1 = points.at(-1).t;
  const x = (t) => L + ((t - t0) / (t1 - t0)) * (W - L - R);
  const y = (v) => T + (1 - (v - min) / (max - min)) * (H - T - B);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `NAV from ${fmtDate(t0)} to ${fmtDate(t1)}` });
  for (let i = 0; i <= 4; i++) {
    const v = min + ((max - min) * i) / 4;
    svg.append(el('line', { class: 'grid', x1: L, x2: W - R, y1: y(v), y2: y(v) }),
      el('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, v.toFixed(2)));
  }
  svg.append(el('text', { x: L, y: H - 6 }, fmtDate(t0)), el('text', { x: W - R, y: H - 6, 'text-anchor': 'end' }, fmtDate(t1)),
    el('polyline', { class: 'series', points: points.map((p) => `${x(p.t)},${y(p.nav)}`).join(' ') }));
  const cross = el('line', { class: 'cross', y1: T, y2: H - B, visibility: 'hidden' });
  const dot = el('circle', { class: 'dot', r: 5, visibility: 'hidden' });
  svg.append(cross, dot);
  const show = (e) => {
    const rect = svg.getBoundingClientRect();
    const t = t0 + ((((e.clientX - rect.left) / rect.width) * W - L) / (W - L - R)) * (t1 - t0);
    const p = points.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
    for (const [k, v] of [['x1', x(p.t)], ['x2', x(p.t)]]) cross.setAttribute(k, v);
    dot.setAttribute('cx', x(p.t)); dot.setAttribute('cy', y(p.nav));
    cross.setAttribute('visibility', 'visible'); dot.setAttribute('visibility', 'visible');
    readout.textContent = `${fmtDate(p.t)}: NAV ₹${p.nav.toFixed(4)}`;
  };
  svg.addEventListener('pointermove', show);
  svg.addEventListener('pointerdown', show);
  box.append(svg);
}

const money = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const compact = (n) => `₹${n.toLocaleString('en-IN', { notation: 'compact', maximumFractionDigits: 1 })}`;

// Two lines on one rupee axis: amount invested and market value.
export function drawGrowth(box, readout, points) {
  box.replaceChildren();
  readout.textContent = '';
  if (points.length < 2) { box.textContent = 'The graph appears once there is more than one date to show.'; return; }
  const W = Math.max(box.clientWidth, 280);
  // Round the axis up to four equal steps of a readable size.
  const rough = (Math.max(...points.flatMap((p) => [p.invested, p.value])) || 4) / 4;
  const unit = 10 ** Math.floor(Math.log10(rough));
  const max = 4 * unit * [1, 2, 2.5, 5, 10].find((m) => m * unit >= rough);
  const t0 = points[0].t, t1 = points.at(-1).t;
  const x = (t) => L + ((t - t0) / (t1 - t0)) * (W - L - R);
  const y = (v) => T + (1 - v / max) * (H - T - B);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Invested amount and value from ${fmtDate(t0)} to ${fmtDate(t1)}` });
  for (let i = 0; i <= 4; i++) {
    const v = (max * i) / 4;
    svg.append(el('line', { class: 'grid', x1: L, x2: W - R, y1: y(v), y2: y(v) }),
      el('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, compact(v)));
  }
  svg.append(el('text', { x: L, y: H - 6 }, fmtDate(t0)), el('text', { x: W - R, y: H - 6, 'text-anchor': 'end' }, fmtDate(t1)));
  for (const key of ['invested', 'value']) {
    svg.append(el('polyline', { class: `series ${key}`, points: points.map((p) => `${x(p.t)},${y(p[key])}`).join(' ') }));
  }
  const cross = el('line', { class: 'cross', y1: T, y2: H - B });
  svg.append(cross);
  const select = (p) => {
    cross.setAttribute('x1', x(p.t));
    cross.setAttribute('x2', x(p.t));
    readout.textContent = `${fmtDate(p.t)}: Invested ${money(p.invested)} · Value ${money(p.value)}`;
  };
  const show = (e) => {
    const rect = svg.getBoundingClientRect();
    const t = t0 + ((((e.clientX - rect.left) / rect.width) * W - L) / (W - L - R)) * (t1 - t0);
    select(points.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a)));
  };
  svg.addEventListener('pointermove', show);
  svg.addEventListener('pointerdown', show);
  select(points.at(-1));
  box.append(svg);
}

// One bar per fund, largest first, showing its share of the current value.
export function drawAllocation(box, funds) {
  const total = funds.reduce((s, f) => s + f.value, 0);
  box.replaceChildren(...[...funds].sort((a, b) => b.value - a.value).map((f) => {
    const share = total ? (f.value / total) * 100 : 0;
    const row = document.createElement('div');
    row.className = 'alloc';
    const name = document.createElement('div'), figure = document.createElement('b');
    name.textContent = f.name;
    figure.textContent = `${share.toFixed(1)}% · ${money(f.value)}`;
    const svg = el('svg', { width: '100%', height: 12, 'aria-hidden': 'true' });
    svg.append(el('rect', { class: 'track', width: '100%', height: 12, rx: 4 }),
      el('rect', { class: 'bar', width: `${share}%`, height: 12, rx: 4 }));
    row.append(name, figure, svg);
    return row;
  }));
}
