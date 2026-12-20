// Rádio: proxy fino para a API pública Radio Browser (https://docs.radio-browser.info).
// A página fala só com /api/radio/* (mesma origem); aqui ficam o User-Agent, a escolha do servidor,
// o cache e a validação dos parâmetros. Nada é gravado em disco e nenhum áudio passa pela ponte.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let version = '0';
try { version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version ?? '0'; } catch { /* sem versão */ }
const UA = `SC-MFD/${version} (community Star Citizen MFD)`;

const DISCOVERY = 'https://all.api.radio-browser.info/json/servers';
const FALLBACK = ['https://de1.api.radio-browser.info', 'https://fi1.api.radio-browser.info'];
const TIMEOUT_MS = 10_000;

// ---------- servidores ----------
let servers = FALLBACK;
let serversAt = 0;
async function refreshServers() {
  if (Date.now() - serversAt < 3_600_000) return;
  serversAt = Date.now(); // mesmo se falhar, não insiste por 1 h
  try {
    const r = await fetch(DISCOVERY, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!r.ok) return;
    const names = [...new Set((await r.json()).map((s) => String(s.name)).filter((n) => /^[a-z0-9.-]+\.radio-browser\.info$/i.test(n)))];
    if (names.length) servers = names.map((n) => `https://${n}`);
  } catch { /* usa a lista anterior */ }
}

// ---------- cache simples (TTL, tamanho limitado) ----------
const cache = new Map();
const MAX_CACHE = 200;
function cacheGet(key) {
  const e = cache.get(key);
  if (!e) return undefined;
  if (e.exp < Date.now()) { cache.delete(key); return undefined; }
  return e.value;
}
function cacheSet(key, value, ttlMs) {
  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
  cache.set(key, { value, exp: Date.now() + ttlMs });
}

/** GET numa instância do Radio Browser, trocando de servidor se uma falhar. */
async function rb(pathAndQuery, { ttlMs = 0 } = {}) {
  const hit = ttlMs ? cacheGet(pathAndQuery) : undefined;
  if (hit !== undefined) return hit;
  await refreshServers();
  const order = [...servers].sort(() => Math.random() - 0.5);
  let lastErr;
  for (const base of order) {
    try {
      const r = await fetch(base + pathAndQuery, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json();
      if (ttlMs) cacheSet(pathAndQuery, data, ttlMs);
      return data;
    } catch (e) { lastErr = e; }
  }
  throw new Error(`Radio Browser indisponível (${lastErr?.message ?? 'sem resposta'})`);
}

// ---------- normalização ----------
const isHttp = (u) => /^https?:\/\//i.test(u ?? '');
const clip = (s, n) => String(s ?? '').slice(0, n);

/** Só os campos que a UI usa. Descarta HLS (o player nativo não toca todos) e URLs que não são http(s). */
function slim(s) {
  const url = s.url_resolved || s.url;
  if (!isHttp(url) || s.hls === 1) return null;
  return {
    id: String(s.stationuuid),
    name: clip(s.name, 120).trim() || '(sem nome)',
    url,
    favicon: isHttp(s.favicon) ? clip(s.favicon, 500) : '',
    country: clip(s.country, 60), cc: clip(s.countrycode, 2),
    state: clip(s.state, 60), tags: clip(s.tags, 120),
    codec: clip(s.codec, 12), bitrate: Number(s.bitrate) || 0,
  };
}

const UUID = /^[0-9a-f-]{36}$/i;

// ---------- API usada pela página ----------
export async function countries() {
  const list = await rb('/json/countries?hidebroken=true', { ttlMs: 24 * 3_600_000 });
  return list
    .filter((c) => /^[A-Z]{2}$/.test(c.iso_3166_1 ?? '') && c.name && c.stationcount > 0)
    .map((c) => ({ code: c.iso_3166_1, name: clip(c.name, 60), count: c.stationcount }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt'));
}

/** Busca por país (código ISO de 2 letras) e/ou trecho do nome. Ordena pelas mais ouvidas. */
export async function stations({ country = '', q = '', offset = 0, limit = 30 } = {}) {
  const cc = String(country).toUpperCase();
  if (cc && !/^[A-Z]{2}$/.test(cc)) throw Object.assign(new Error('país inválido'), { status: 400 });
  limit = Math.max(1, Math.min(60, Number(limit) || 30));
  offset = Math.max(0, Math.min(100_000, Number(offset) || 0));
  const p = new URLSearchParams({ hidebroken: 'true', order: 'clickcount', reverse: 'true', limit: String(limit), offset: String(offset) });
  if (cc) p.set('countrycode', cc);
  if (q) p.set('name', clip(q, 80));
  const raw = await rb(`/json/stations/search?${p}`, { ttlMs: 300_000 });
  return {
    stations: raw.map(slim).filter(Boolean),
    next: offset + raw.length,           // a UI pagina pelo total bruto (os HLS filtrados não contam)
    more: raw.length === limit,
  };
}

/** Avisa o catálogo que a estação foi ouvida (contador de cliques, pedido pela documentação). */
export async function click(id) {
  if (!UUID.test(id)) throw Object.assign(new Error('id inválido'), { status: 400 });
  await rb(`/json/url/${id}`);
}

/** Atende /api/radio/*. Devolve true se tratou a requisição. */
export async function handleRadio(req, res, url) {
  if (!url.pathname.startsWith('/api/radio/')) return false;
  const send = (code, body) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
  const route = url.pathname.slice('/api/radio/'.length);
  try {
    if (req.method === 'GET' && route === 'countries') return send(200, await countries()), true;
    if (req.method === 'GET' && route === 'stations') {
      const g = (k) => url.searchParams.get(k) ?? '';
      return send(200, await stations({ country: g('country'), q: g('q'), offset: g('offset'), limit: g('limit') })), true;
    }
    if (req.method === 'POST' && route.startsWith('click/')) { await click(route.slice(6)); return send(204, {}), true; }
    send(404, { error: 'rota desconhecida' });
  } catch (e) {
    send(e.status ?? 502, { error: e.message });
  }
  return true;
}
