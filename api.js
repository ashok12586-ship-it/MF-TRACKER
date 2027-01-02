import { parseHistory } from './calc.js';

const BASE = 'https://api.mfapi.in/mf';
const cache = new Map();

// Newer NAVs copied from AMFI by .github/workflows/nav.yml, used when MFapi.in is behind.
const AMFI = 'https://raw.githubusercontent.com/ashok12586-ship-it/MF-TRACKER/nav-data/nav.json';
const amfi = fetch(AMFI, { cache: 'no-cache', signal: AbortSignal.timeout(15000) })
  .then((res) => (res.ok ? res.json() : {}))
  .catch(() => ({}));

async function addLatest(code, history) {
  const [t, nav, prevT, prevNav] = (await amfi)[code] ?? [];
  for (const point of [{ t: prevT, nav: prevNav }, { t, nav }]) {
    if (point.nav > 0 && point.t > history.at(-1).t) history.push(point);
  }
}

async function getJson(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(`Data service returned ${res.status}`);
      return await res.json();
    } catch (err) {
      if (attempt === 4) throw new Error('Fund data service is busy. Please try again in a few minutes.');
      await new Promise((done) => setTimeout(done, attempt * 2000));
    }
  }
}

export async function searchFunds(query) {
  const list = await getJson(`${BASE}/search?q=${encodeURIComponent(query)}`);
  if (!Array.isArray(list)) throw new Error('Unexpected search response');
  return list;
}

export async function getFund(code, { fresh = false } = {}) {
  if (!fresh && cache.has(code)) return cache.get(code);
  const body = await getJson(`${BASE}/${Number(code)}`);
  const history = parseHistory(body.data ?? []);
  if (!history.length) throw new Error('No NAV data for this fund');
  await addLatest(Number(code), history);
  const fund = { meta: body.meta ?? {}, history };
  cache.set(code, fund);
  return fund;
}
