// Núcleo do MFD: conexão com a ponte, carrossel de páginas (plugins), barra de status fixa e barra de boost.
import * as ui from './lib/ui.js';
import statusbar from './lib/statusbar.js';
import { openScreenPicker } from './lib/screens.js';
import { openSettings, settingsAvailable } from './lib/settings.js';
import * as shipDb from './lib/ships.js';

// Tema automático: cada fabricante tem o seu (web/themes.css). "auto" segue a nave em que você está.
const THEME_BY_MAKER = {
  AEGS: 'aegis', ANVL: 'anvil', DRAK: 'drake', RSI: 'rsi', MISC: 'misc', ORIG: 'origin', CRUS: 'crusader', MRAI: 'mirai',
  KRIG: 'kruger', ARGO: 'argo', ESPR: 'esperia', VNCL: 'esperia', CNOU: 'cnou', GAMA: 'gatac', GLSN: 'greys',
  GRIN: 'greycat', TMBL: 'tumbril', XNAA: 'aopoa', BANU: 'banu',
};
const ALL_THEMES = [...new Set(Object.values(THEME_BY_MAKER))];

const $ = (id) => document.getElementById(id);
const pageEl = $('page');

const state = {
  config: null,
  pages: [],
  current: null,
  frame: null,
  actions: new Map(),
  status: { state: 'connecting' },
  ws: null,
  feedHz: 0,
};

// ---------- API entregue às páginas ----------
let actionSeq = 0;
const pending = new Map();
const api = {
  ui,
  get frame() { return state.frame; },
  get actions() { return state.actions; },
  get config() { return state.config; },
  get feedHz() { return state.feedHz; },
  get mock() { return !!state.config?.mock; },
  /** Dispara uma ação do jogo pelo nome. Resolve com { status } (OK, RATE_LIMITED, FILTERED...). */
  trigger(name, holdMs) {
    if (!state.ws || state.ws.readyState !== 1) return Promise.resolve({ status: 'OFFLINE' });
    const id = ++actionSeq;
    state.ws.send(JSON.stringify({ type: 'action', id, name, holdMs }));
    return new Promise((resolve) => pending.set(id, resolve));
  },
  hasAction: (name) => !!name && state.actions.has(name),
  /** Nome da ação ligada a um controle do painel (config.json → "actions"), ou null. */
  actionFor: (key) => state.config?.actions?.[key] ?? null,
  /** Faixas de velocidade da nave atual: config.json → "ships" (tem prioridade), senão a base web/data/ships.json. */
  shipProfile(v) {
    const ships = state.config?.ships ?? [];
    const id = `${v?.name ?? ''} ${v?.class_name ?? ''}`.toLowerCase();
    const own = ships.find((s) => s.match && id.includes(String(s.match).toLowerCase()));
    const base = shipDb.lookup(v);
    return own || base ? { ...base, ...own } : null;
  },
  toast,
  goTo: (id) => selectPage(id),
  step: (d) => stepPage(d),
  /** Avisa o núcleo que a página criou novos elementos com data-control. */
  refreshControls: () => refreshControls(),
};

// Cliques nas setas das abas (data-nav) e nos controles (data-control="gear" etc.), em qualquer lugar.
document.addEventListener('click', async (e) => {
  const nav = e.target.closest('[data-nav]');
  if (nav) return stepPage(Number(nav.dataset.nav));
  const ctl = e.target.closest('[data-control]');
  if (!ctl) return;
  const name = api.actionFor(ctl.dataset.control);
  if (!api.hasAction(name)) return;
  const r = await api.trigger(name, Number(ctl.dataset.hold) || undefined);
  if (r.status !== 'OK') toast(`${ctl.dataset.control.toUpperCase()}: ${r.status}`, true);
});

function refreshControls() {
  document.querySelectorAll('[data-control]').forEach((el) => {
    el.classList.toggle('act', api.hasAction(api.actionFor(el.dataset.control)));
  });
}

// ---------- páginas ----------
async function loadPages(ids) {
  const mods = await Promise.all(ids.map(async (id) => {
    try {
      const m = await import(`./pages/${id}.js`);
      return { id, ...m.default };
    } catch (e) {
      console.error(`Falha ao carregar a página ${id}`, e);
      return null;
    }
  }));
  return mods.filter(Boolean);
}

function stepPage(d) {
  const n = state.pages.length;
  if (!n) return;
  const i = Math.max(0, state.pages.indexOf(state.current));
  selectPage(state.pages[(i + d + n) % n].id);
}

function selectPage(id) {
  const next = state.pages.find((p) => p.id === id);
  if (!next || next === state.current) return;
  state.current?.unmount?.(api);
  pageEl.innerHTML = '';
  state.current = next;
  localStorage.setItem('mfd.page', id);
  next.mount?.(pageEl, api);
  refreshControls();
  if (state.frame) next.update?.(state.frame, api);
}

// ---------- status / toast ----------
let toastTimer;
function toast(text, bad = false) {
  const t = $('toast');
  t.textContent = text;
  t.className = bad ? 'bad' : '';
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 2200);
}

function renderStatus() {
  const s = state.status;
  const msgs = {
    connecting: ['CONNECTING', 'Conectando ao jogo…'],
    disconnected: ['NO TELEMETRY', 'Abra o Star Citizen e ligue\nOptions › Comms, FOIP, VR & Head Tracking › Game Telemetry'],
    auth_error: settingsAvailable()
      ? (s.reason === 'rejected'
        ? ['PASSPHRASE REJECTED', 'O jogo recusou a passphrase. Aperte S e cole a nova\n(a janela explica como pegá-la no jogo)']
        : ['PASSPHRASE NEEDED', 'Aperte S para informar a Game Telemetry Passphrase\n(a janela explica como pegá-la no jogo)'])
      : ['PASSPHRASE REJECTED', 'Copie a Game Telemetry Passphrase do jogo\npara o config.local.json e reinicie a ponte'],
    bridge_down: ['BRIDGE OFFLINE', 'Rode  npm start  no PC do jogo'],
  };
  const [title, text] = msgs[s.state] ?? [s.state, ''];
  $('overlay').hidden = s.state === 'connected';
  $('overlay-title').textContent = title;
  $('overlay-text').textContent = `${text}${s.detail ? `\n\n(${s.detail})` : ''}`;
}

// ---------- barra de boost (direita) ----------
function updateBoost(f) {
  const b = f?.vehicle?.state?.flight?.instruments?.boost;
  const r = Math.max(0, Math.min(1, b?.reserves ?? 0));
  const bar = document.querySelector('#boost .track i');
  bar.style.height = `${r * 100}%`;
  bar.style.setProperty('--full', `${r > 0 ? 100 / r : 100}%`);
  $('boost-pct').textContent = b ? `${Math.round(r * 100)}%` : '—';
}

// ---------- WebSocket ----------
let frameCount = 0;
setInterval(() => { state.feedHz = frameCount; frameCount = 0; }, 1000);

function connect() {
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  state.ws = ws;
  ws.onmessage = async (ev) => {
    const msg = JSON.parse(ev.data);
    switch (msg.type) {
      case 'config':
        if (!state.config) {
          state.config = msg.config;
          state.themeMode = new URLSearchParams(location.search).get('theme') ?? localStorage.getItem('mfd.theme') ?? msg.config.theme ?? 'auto';
          applyTheme();
          statusbar.mount($('statusbar'), api);
          state.pages = await loadPages(msg.config.pages ?? []);
          const want = new URLSearchParams(location.search).get('page') ?? localStorage.getItem('mfd.page');
          selectPage(state.pages.some((p) => p.id === want) ? want : state.pages[0]?.id);
        }
        break;
      case 'status':
        state.status = msg; renderStatus();
        // App desktop: pede a passphrase sozinho na primeira vez (ou quando o jogo a recusa), uma vez por sessão.
        if (msg.state === 'auth_error' && settingsAvailable() && !state.askedPassphrase) { state.askedPassphrase = true; openSettings({ reason: msg.reason }); }
        break;
      case 'actions':
        state.actions = new Map(msg.actions.map((a) => [a.action_name, a]));
        refreshControls();
        state.current?.onActions?.(api);
        break;
      case 'frame':
        frameCount++;
        state.frame = msg.frame;
        scheduleDraw();
        break;
      case 'action_result': pending.get(msg.id)?.(msg); pending.delete(msg.id); break;
    }
  };
  ws.onclose = () => {
    state.status = { state: 'bridge_down' };
    renderStatus();
    setTimeout(connect, 1500);
  };
}

/** Aplica o tema escolhido; em "auto", o do fabricante da nave atual (ou config.themeFallback). */
function applyTheme() {
  const mode = state.themeMode ?? 'auto';
  const theme = mode !== 'auto' ? mode
    : THEME_BY_MAKER[shipDb.makerCode(state.frame?.vehicle?.state)] ?? state.config?.themeFallback ?? 'aegis';
  if (document.documentElement.dataset.theme !== theme) document.documentElement.dataset.theme = theme;
}

// Desenha no máximo uma vez por quadro de vídeo.
let drawQueued = false;
function scheduleDraw() {
  if (drawQueued) return;
  drawQueued = true;
  requestAnimationFrame(() => {
    drawQueued = false;
    const f = state.frame;
    try { state.current?.update?.(f, api); } catch (e) { console.error(e); }
    try { statusbar.update(f, api); } catch (e) { console.error(e); }
    updateBoost(f);
    applyTheme();
  });
}

// ---------- teclado / tela cheia / gesto ----------
document.addEventListener('keydown', (e) => {
  if (e.key === 'f' || e.key === 'F') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  if ((e.key === 's' || e.key === 'S') && settingsAvailable() && !e.target.closest?.('input')) openSettings();
  if (e.key === 'm' || e.key === 'M') { if (document.fullscreenElement) document.exitFullscreen(); openScreenPicker(); }
  if (e.key === 'ArrowRight' || e.key === 'PageDown') stepPage(1);
  if (e.key === 'ArrowLeft' || e.key === 'PageUp') stepPage(-1);
  if (e.key === 't' || e.key === 'T') { // alterna o tema
    const themes = ['auto', ...(state.config?.themes ?? ALL_THEMES).filter((t) => t !== 'auto')];
    state.themeMode = themes[(themes.indexOf(state.themeMode) + 1) % themes.length];
    localStorage.setItem('mfd.theme', state.themeMode);
    applyTheme();
    toast(state.themeMode === 'auto' ? `TEMA: AUTO (${document.documentElement.dataset.theme.toUpperCase()})` : `TEMA: ${state.themeMode.toUpperCase()}`);
  }
  const n = '1234567890'.indexOf(e.key);
  if (n >= 0 && state.pages[n]) selectPage(state.pages[n].id);
});
document.addEventListener('dblclick', (e) => {
  if (!e.target.closest('button,[data-control]') && !document.fullscreenElement) openScreenPicker();
});
let swipeX = null;
pageEl.addEventListener('pointerdown', (e) => { swipeX = e.clientX; });
pageEl.addEventListener('pointerup', (e) => {
  if (swipeX !== null && Math.abs(e.clientX - swipeX) > window.innerWidth * 0.15) stepPage(e.clientX < swipeX ? 1 : -1);
  swipeX = null;
});

renderStatus();
connect();
if (!document.fullscreenElement && new URLSearchParams(location.search).get('picker') !== '0') openScreenPicker();
