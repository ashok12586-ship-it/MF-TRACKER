import { parseHistory } from './calc.js';

const BASE = 'https://api.mfapi.in/mf';
const cache = new Map();

async function getJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`Data service returned ${res.status}`);
  return res.json();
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
  const fund = { meta: body.meta ?? {}, history };
  cache.set(code, fund);
  return fund;
}
