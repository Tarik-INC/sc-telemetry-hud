// Utilitários para as páginas do MFD. Textos vindos do jogo vão sempre por textContent.

/**
 * Monta o HTML (fixo, escrito pela página) e devolve os elementos marcados com data-k.
 *   const k = ui.build(el, `<div data-k="speed"></div>`); k.speed.textContent = '123';
 */
export function build(root, html) {
  root.innerHTML = html;
  return refs(root);
}
export function refs(root) {
  const r = {};
  root.querySelectorAll('[data-k]').forEach((n) => (r[n.dataset.k] = n));
  return r;
}

export const text = (node, v) => { const s = String(v ?? ''); if (node && node.textContent !== s) node.textContent = s; };
export const cls = (node, c) => { if (node && node.className !== c) node.className = c; };

/** Número formatado no padrão do jogo (1,234.5); '—' quando não há dado. */
export function num(v, digits = 0) {
  if (v === undefined || v === null || Number.isNaN(v)) return '—';
  return Number(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
export const pct = (r, d = 0) => (r === undefined || r === null ? '—' : `${num(r * 100, d)}%`);

/** Distâncias: m, km, Mm, Gm. */
export function dist(m) {
  if (m === undefined || m === null) return '—';
  const a = Math.abs(m);
  if (a < 1e4) return `${num(m)} m`;
  if (a < 1e6) return `${num(m / 1e3, 1)} km`;
  if (a < 1e9) return `${num(m / 1e6, 1)} Mm`;
  return `${num(m / 1e9, 2)} Gm`;
}

/**
 * Altitude de radar. Sem terreno ao alcance (no espaço), o jogo manda o maior float32 (~3.4e38) em vez de omitir o campo:
 * mostra '—'. Campo ausente continua valendo 0 (no chão).
 */
export const radarAlt = (m) => (m >= 1e30 ? '—' : dist(m ?? 0));

export function duration(s) {
  if (s === undefined || s === null) return '—';
  s = Math.max(0, Math.round(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}

/** 'VEHICLE_MASTER_MODE_SCM' -> 'SCM'. */
export function enumName(v, prefix) {
  if (!v) return '—';
  return v.startsWith(prefix) ? v.slice(prefix.length).replaceAll('_', ' ') : v;
}

/** Preenche uma .bar (0..1) com cor de alerta opcional. */
export function bar(node, ratio, { warnBelow, badBelow } = {}) {
  if (!node) return;
  const r = Math.max(0, Math.min(1, Number(ratio) || 0));
  node.firstElementChild.style.width = `${r * 100}%`;
  node.classList.toggle('bad', badBelow !== undefined && r < badBelow);
  node.classList.toggle('warn', warnBelow !== undefined && r < warnBelow && !(badBelow !== undefined && r < badBelow));
}
export const ratio = (g) => (g && g.max ? (g.current ?? 0) / g.max : undefined);

/** HTML da aba verde "‹ TÍTULO ›" que troca de página. */
export const tab = (title) => `<div class="tab"><button data-nav="-1" aria-label="anterior">‹</button><span>${title}</span><button data-nav="1" aria-label="próxima">›</button></div>`;

/**
 * HTML de um botão-alternador (ex.: COUPLED ON ■). `control` é a chave em config.json → actions;
 * se houver ação liberada pelo jogo, o botão fica clicável.
 */
export const toggle = (k, label, { icon = '', control = '', hold = 0 } = {}) =>
  `<div class="tgl" data-k="${k}"${control ? ` data-control="${control}"` : ''}${hold ? ` data-hold="${hold}"` : ''}>` +
  `${icon ? `<span class="ic">${icon}</span>` : ''}<span>${label}</span><span class="st" data-k="${k}St"></span></div>`;

/** Atualiza um alternador: on = true/false/undefined (indisponível). */
export function setToggle(el, stEl, on, onText = 'ON', offText = 'OFF') {
  el.classList.toggle('on', !!on);
  text(stEl, on === undefined ? '—' : on ? onText : offText);
}

/**
 * Régua de velocidade: escala de 0 ao máximo, marcadores SCM/BST/NAV opcionais (config.json → ships) e cursor.
 * `el` é um <div class="scale">.
 */
export function speedScale(el, speed, profile) {
  const max = profile?.nav ?? profile?.max ?? profile?.boost ?? 1200;
  const x = (v) => Math.max(0, Math.min(100, (v / max) * 100));
  const key = [max, profile?.scm, profile?.boost, profile?.nav, profile?.max].join('|');
  if (el.dataset.key !== key) {
    el.dataset.key = key;
    let ticks = '';
    for (let i = 0; i <= 40; i++) ticks += `<line x1="${i * 2.5}" x2="${i * 2.5}" y1="${i % 4 ? 55 : 30}" y2="100" stroke="#8a949c" stroke-width="${i % 4 ? 0.25 : 0.4}"/>`;
    const marks = [['scm', 'SCM', ''], ['boost', 'BST', ' bst'], ['nav', 'NAV', ''], ['max', 'MAX', '']]
      .filter(([key]) => Number(profile?.[key]))
      .map(([key, l, c]) => `<span class="mk${c}" style="left:${Math.min(Math.max(x(profile[key]), 4), 96)}%">${l} ${Number(profile[key])}</span>`).join('');
    el.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><line x1="0" x2="100" y1="99" y2="99" stroke="#8a949c" stroke-width="1"/>${ticks}</svg>${marks}<i class="cur"></i>`;
  }
  el.querySelector('.cur').style.left = `${x(speed ?? 0)}%`;
}

/** Cor atual de uma variável CSS. */
export const color = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
