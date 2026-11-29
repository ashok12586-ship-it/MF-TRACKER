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
