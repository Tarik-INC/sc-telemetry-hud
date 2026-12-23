// Rádio: player compacto (painel inferior direito) + navegador de estações (busca, país, favoritos).
// As estações vêm do catálogo Radio Browser, via a ponte (/api/radio/*). O áudio toca direto no <audio>
// desta página: nada passa pela ponte. Textos de fora (nomes de estações) entram sempre por textContent.
import * as ui from './ui.js';

const KEY = 'mfd.radio';
const MAX_FAV = 200;

const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; };

// ---------- ícones (Heroicons, servidos pela ponte em /icons/; viram máscara e herdam a cor do texto) ----------
const ICONS = {
  play: 'solid/play', pause: 'solid/pause', stop: 'solid/stop', prev: 'solid/backward', next: 'solid/forward',
  list: 'solid/queue-list', star: 'outline/star', starOn: 'solid/star', radio: 'solid/radio', music: 'solid/musical-note',
};
export const icon = (n) => {
  const url = `url(/icons/${ICONS[n]}.svg)`;
  return `<span class="hi" style="-webkit-mask-image:${url};mask-image:${url}" aria-hidden="true"></span>`;
};

// ---------- estado salvo (favoritos, última estação, volume, país) ----------
const state = { fav: [], last: null, vol: 0.8, country: 'BR' };
try { Object.assign(state, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* começa limpo */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* sem armazenamento */ } };
const isFav = (id) => state.fav.some((s) => s.id === id);

// ---------- API (ponte) ----------
async function api(path, opts) {
  const r = await fetch(`/api/radio/${path}`, opts);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.status === 204 ? null : r.json();
}

// ---------- áudio ----------
const audio = new Audio();
audio.preload = 'none';
audio.volume = Math.max(0, Math.min(1, Number(state.vol) || 0.8));

let cur = state.last;          // estação atual (pronta para tocar)
let list = [];                 // lista de onde veio (para anterior/próxima)
let status = 'idle';           // idle | loading | live | error
let loadTimer = null;
const listeners = new Set();
const emit = () => listeners.forEach((f) => f());

function setStatus(s) { status = s; clearTimeout(loadTimer); if (s === 'loading') loadTimer = setTimeout(() => { if (status === 'loading') { halt(); setStatus('error'); } }, 20000); emit(); }

function halt() { // parar de verdade: transmissão ao vivo não deve "continuar de onde parou"
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
}

function start() {
  if (!cur) return false;
  setStatus('loading');
  audio.src = cur.url;
  audio.play().catch((e) => { if (e.name !== 'AbortError') { halt(); setStatus('error'); } });
  api(`click/${encodeURIComponent(cur.id)}`, { method: 'POST' }).catch(() => {}); // contador de ouvintes do catálogo
  return true;
}
function stop() { halt(); setStatus('idle'); }

function setStation(st, { play = false, from } = {}) {
  cur = st; state.last = st; save();
  if (from) list = from;
  if (play) start(); else if (status !== 'idle') stop();
  updateMediaSession();
  emit();
}

function step(dir) {
  const pool = list.length ? list : state.fav;
  if (!pool.length) return false;
  const i = pool.findIndex((s) => s.id === cur?.id);
  const next = pool[(i + dir + pool.length) % pool.length];
  if (next) setStation(next, { play: true, from: pool });
  return true;
}

function toggleFav(st = cur) {
  if (!st) return;
  state.fav = isFav(st.id) ? state.fav.filter((s) => s.id !== st.id) : [st, ...state.fav].slice(0, MAX_FAV);
  save(); emit();
}

audio.addEventListener('playing', () => setStatus('live'));
audio.addEventListener('waiting', () => { if (status === 'live') setStatus('loading'); });
audio.addEventListener('error', () => { if (audio.getAttribute('src')) { halt(); setStatus('error'); } });

let active = true;             // false no modo Spotify: o rádio para e solta as teclas multimídia

function updateMediaSession() {
  if (!active || !('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = cur ? new MediaMetadata({ title: cur.name, artist: cur.country || 'Rádio' }) : null;
    navigator.mediaSession.setActionHandler('play', () => start());
    navigator.mediaSession.setActionHandler('pause', () => stop());
    navigator.mediaSession.setActionHandler('stop', () => stop());
    navigator.mediaSession.setActionHandler('previoustrack', () => step(-1));
    navigator.mediaSession.setActionHandler('nexttrack', () => step(1));
  } catch { /* navegador sem suporte completo */ }
}

function releaseMediaSession() {
  if (!('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = null;
    for (const a of ['play', 'pause', 'stop', 'previoustrack', 'nexttrack']) navigator.mediaSession.setActionHandler(a, null);
  } catch { /* navegador sem suporte completo */ }
}

const meta = (s) => [s.country, s.state, [s.codec, s.bitrate ? `${s.bitrate}k` : ''].filter(Boolean).join(' ')].filter(Boolean).join(' — ');

// ---------- painel compacto ----------
const STATE_TXT = { idle: ['', 'dim'], loading: ['CONECTANDO…', 'warn'], live: ['● NO AR', 'ok'], error: ['SEM SINAL', 'bad'] };

/** Monta o modo Rádio em `panel`; o estado vai para o cabeçalho por onState(texto, cor). Devolve { setActive(on) }. */
export function mountRadio(panel, onState) {
  panel.innerHTML = `
    <div class="rd-now">
      <img class="rd-ico" data-k="ico" alt="" hidden referrerpolicy="no-referrer">
      <div class="rd-txt"><div class="v rd-name ellipsis" data-k="name"></div><div class="lbl tiny ellipsis" data-k="meta"></div></div>
    </div>
    <div class="rd-ctl">
      <button class="rd-btn" data-k="prev" title="Estação anterior">${icon('prev')}</button>
      <button class="rd-btn rd-play" data-k="play" title="Tocar / parar"></button>
      <button class="rd-btn" data-k="next" title="Próxima estação">${icon('next')}</button>
      <button class="rd-btn" data-k="fav" title="Favoritar"></button>
      <label class="rd-vol"><span class="lbl tiny">VOL</span><input type="range" min="0" max="1" step="0.01" data-k="vol" aria-label="Volume"></label>
      <button class="rd-btn rd-browse" data-k="browse" title="Escolher estação">${icon('list')}<span>ESTAÇÕES</span></button>
    </div>`;
  const k = ui.refs(panel);
  k.vol.value = audio.volume;

  k.play.addEventListener('click', () => { if (status === 'idle' || status === 'error') { if (!start()) openBrowser(); } else stop(); });
  k.prev.addEventListener('click', () => { if (!step(-1)) openBrowser(); });
  k.next.addEventListener('click', () => { if (!step(1)) openBrowser(); });
  k.fav.addEventListener('click', () => toggleFav());
  k.browse.addEventListener('click', () => openBrowser());
  k.vol.addEventListener('input', () => { audio.volume = Number(k.vol.value); state.vol = audio.volume; save(); });

  const render = () => {
    onState(...STATE_TXT[status]);
    ui.text(k.name, cur ? cur.name : 'Escolha uma estação');
    ui.text(k.meta, cur ? meta(cur) : 'Toque em ESTAÇÕES para buscar rádios do mundo todo');
    const on = status === 'loading' || status === 'live';
    k.play.innerHTML = icon(on ? 'stop' : 'play');
    k.play.classList.toggle('on', status === 'live');
    k.fav.innerHTML = icon(cur && isFav(cur.id) ? 'starOn' : 'star');
    k.fav.classList.toggle('on', !!cur && isFav(cur.id));
    k.fav.disabled = !cur;
    // Ícone da estação; se a imagem falhar, lembra qual falhou para não reexibi-la quebrada.
    const fav = cur?.favicon && k.ico.dataset.bad !== cur.favicon ? cur.favicon : '';
    if (fav) { if (k.ico.getAttribute('src') !== fav) k.ico.src = fav; k.ico.hidden = false; } else { k.ico.hidden = true; k.ico.removeAttribute('src'); }
  };
  k.ico.addEventListener('error', () => { k.ico.dataset.bad = cur?.favicon ?? ''; k.ico.hidden = true; });
  listeners.add(render);
  render();
  updateMediaSession();
  return {
    setActive(on) {
      active = on;
      if (on) updateMediaSession(); else { stop(); releaseMediaSession(); }
    },
  };
}

// ---------- navegador de estações ----------
let browser = null;
let countriesCache = null;

export function openBrowser() {
  if (browser) return;
  const root = el('div', 'picker');
  const box = el('div', 'picker-box rd-box');
  const title = el('div', 'tab'); title.append(el('span', '', 'RÁDIO'));

  const tabs = el('div', 'rd-tabs');
  const tabFav = el('button', 'rd-tab'); tabFav.type = 'button';
  const tabSearch = el('button', 'rd-tab'); tabSearch.type = 'button'; tabSearch.textContent = 'BUSCAR';
  tabs.append(tabFav, tabSearch);

  const filters = el('div', 'rd-filters');
  const country = el('select', 'rd-select'); country.setAttribute('aria-label', 'País');
  const q = el('input', 'rd-input'); q.type = 'search'; q.placeholder = 'Buscar pelo nome da rádio'; q.spellcheck = false; q.maxLength = 80;
  filters.append(country, q);

  const listEl = el('div', 'rd-results');
  const foot = el('div', 'rd-foot');
  const msg = el('span', 'lbl small rd-msg');
  const more = el('button', 'rd-btn rd-more', 'CARREGAR MAIS'); more.type = 'button'; more.hidden = true;
  const close = el('button', 'picker-skip', 'Fechar'); close.type = 'button';
  foot.append(msg, more, close);

  box.append(title, tabs, filters, listEl, foot);
  root.append(box);
  document.body.append(root);
  browser = root;

  let tab = state.fav.length ? 'fav' : 'search';
  let results = [], next = 0, hasMore = false, seq = 0, timer = null, ready = false; // ready: lista de países carregada

  const shut = () => { clearTimeout(timer); seq++; root.remove(); browser = null; listeners.delete(renderFavs); };
  close.addEventListener('click', shut);
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') shut(); e.stopPropagation(); });
  root.addEventListener('click', (e) => { if (e.target === root) shut(); });

  const row = (st, from) => {
    const r = el('div', 'rd-row');
    const pick = el('button', 'rd-pick'); pick.type = 'button';
    if (st.favicon) { const img = el('img', 'rd-fav'); img.alt = ''; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer'; img.addEventListener('error', () => { img.style.visibility = 'hidden'; }); img.src = st.favicon; pick.append(img); } else pick.append(el('span', 'rd-fav'));
    const t = el('span', 'rd-rt');
    t.append(el('b', 'ellipsis', st.name), el('span', 'ellipsis', meta(st)));
    pick.append(t);
    if (cur?.id === st.id) pick.classList.add('cur');
    pick.addEventListener('click', () => { setStation(st, { play: true, from }); shut(); });
    const star = el('button', 'rd-btn rd-star'); star.type = 'button'; star.title = 'Favoritar';
    const paint = () => { star.innerHTML = icon(isFav(st.id) ? 'starOn' : 'star'); star.classList.toggle('on', isFav(st.id)); };
    star.addEventListener('click', () => { toggleFav(st); paint(); if (tab === 'fav') renderFavs(); });
    paint();
    r.append(pick, star);
    return r;
  };

  function renderFavs() {
    if (tab !== 'fav') return;
    tabFav.textContent = `FAVORITOS (${state.fav.length})`;
    listEl.replaceChildren(...state.fav.map((s) => row(s, state.fav)));
    msg.textContent = state.fav.length ? '' : 'Nenhum favorito ainda. Busque uma rádio e toque na estrela.';
  }
  listeners.add(renderFavs);

  async function search(reset) {
    const my = ++seq;
    if (reset) { results = []; next = 0; listEl.replaceChildren(); }
    msg.textContent = 'Carregando…'; more.hidden = true;
    try {
      const p = new URLSearchParams({ country: country.value, q: q.value.trim(), offset: String(next), limit: '30' });
      const d = await api(`stations?${p}`);
      if (my !== seq) return;
      results = results.concat(d.stations); next = d.next; hasMore = d.more;
      listEl.append(...d.stations.map((s) => row(s, results)));
      msg.textContent = results.length ? '' : 'Nenhuma estação encontrada.';
      more.hidden = !hasMore;
    } catch {
      if (my !== seq) return;
      msg.textContent = 'Não consegui carregar a lista. Confira a internet; o catálogo pode estar fora do ar.';
    }
  }

  function show(t) {
    tab = t;
    tabFav.classList.toggle('on', t === 'fav');
    tabSearch.classList.toggle('on', t === 'search');
    filters.hidden = t !== 'search';
    more.hidden = true;
    tabFav.textContent = `FAVORITOS (${state.fav.length})`;
    if (t === 'fav') { seq++; renderFavs(); } else if (ready) { results.length ? (listEl.replaceChildren(...results.map((s) => row(s, results))), more.hidden = !hasMore, msg.textContent = '') : search(true); }
  }

  tabFav.addEventListener('click', () => show('fav'));
  tabSearch.addEventListener('click', () => show('search'));
  more.addEventListener('click', () => search(false));
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => search(true), 400); });
  country.addEventListener('change', () => { state.country = country.value; save(); search(true); });

  // países: busca uma vez por sessão
  (async () => {
    try { countriesCache ??= await api('countries'); } catch { countriesCache = null; }
    const opts = [new Option('Todos os países', '')];
    for (const c of countriesCache ?? [{ code: 'BR', name: 'Brazil', count: 0 }]) opts.push(new Option(`${c.name}${c.count ? ` (${c.count})` : ''}`, c.code));
    country.replaceChildren(...opts);
    country.value = [...country.options].some((o) => o.value === state.country) ? state.country : '';
    ready = true;
    if (tab === 'search' && !results.length) search(true);
  })();

  show(tab);
}
