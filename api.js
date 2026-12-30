import { parseHistory } from './calc.js';

const BASE = 'https://api.mfapi.in/mf';
const cache = new Map();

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
}}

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
  const fund = { meta: body.meta ?? {}, history };
  cache.set(code, fund);
  return fund;
}
