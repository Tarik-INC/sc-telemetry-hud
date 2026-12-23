// Painel da nave (canto esquerdo): logo do fabricante, anel de escudos, HP ou barra de casco e o título "Marca - Veículo".
import * as ui from './ui.js';
import { logoFor, makerCode } from './ships.js';

// Nome sem o fabricante na frente ("RSI Aurora Mk I MR" → "AURORA MK I MR").
function shortName(v) {
  if (!v?.name) return 'NO VEHICLE';
  const maker = String(v.manufacturer ?? '').toLowerCase();
  const words = v.name.trim().split(/\s+/);
  const first = words[0].toLowerCase();
  if (words.length > 1 && (first === String(makerCode(v) ?? '').toLowerCase() || (maker && maker.split(/\s+/)[0] === first))) words.shift();
  return words.join(' ').replace(v.manufacturer || '\u0000', '').trim().toUpperCase();
}

/** variant: 'ring' (HP no canto) ou 'hull' (barra de casco vertical). O anel de escudos aparece nos dois. */
export function mountShip(el, variant = 'ring') {
  const hull = variant === 'hull';
  el.classList.add('panel', 'brackets', 'ship-panel');
  el.innerHTML = `
    <div class="ship-main">
      ${hull ? `<div class="ship-hull"><div class="lbl tiny">HULL</div><div class="vtrack"><i data-k="hullBar"></i></div><div class="tiny" data-k="hullTxt"></div></div>`
             : `<div class="ship-hp"><b data-k="hp"></b><small data-k="hpMax"></small></div>`}
      <div class="ship-shield lbl">SHIELD <span class="v" data-k="sh"></span></div>
      <div class="ship-art">
        <svg class="ship-svg" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="44" fill="none" stroke="var(--track)" stroke-width="5"/>
          <g data-k="arcs"></g>
        </svg>
        <div class="ship-logo" data-k="logo"></div>
      </div>
    </div>
    <div class="ship-id"><span class="v ellipsis ship-brand" data-k="brand"></span><span class="v ship-dash" data-k="dash"></span><span class="v ellipsis ship-name" data-k="name"></span></div>`;
  const k = ui.refs(el);
  return (f) => {
    const v = f?.vehicle?.state;
    // Logo do fabricante (máscara pintada com a cor do tema); sem logo (ex.: Vanduul), mostra o código em texto.
    const logo = logoFor(v), url = logo?.url ?? '', code = url ? '' : (makerCode(v) ?? '');
    if (k.logo.dataset.src !== `${url}|${code}`) {
      k.logo.dataset.src = `${url}|${code}`;
      k.logo.classList.toggle('txt', !url);
      k.logo.style.setProperty('--logo', logo ? `${logo.size}%` : '');
      k.logo.style.setProperty('-webkit-mask-image', url ? `url("${url}")` : '');
      k.logo.style.setProperty('mask-image', url ? `url("${url}")` : '');
      k.logo.textContent = code;
    }
    // Título: "Marca - Veículo".
    const maker = String(v?.manufacturer ?? '').trim().toUpperCase();
    ui.text(k.brand, maker);
    ui.text(k.dash, maker ? ' - ' : '');
    ui.text(k.name, shortName(v));
    if (hull) {
      const h = v?.health;
      k.hullBar.style.height = `${Math.max(0, Math.min(1, h ?? 0)) * 100}%`;
      ui.text(k.hullTxt, ui.pct(h));
    } else {
      ui.text(k.hp, v?.health === undefined ? '—' : ui.num(v.health * 100));
      ui.text(k.hpMax, '100');
    }
    const sh = v?.shields;
    ui.text(k.sh, sh ? ui.pct(sh.level) : 'N/A');
    const faces = sh?.faces?.length ? sh.faces : sh ? [sh.level] : [];
    // Arcos: 1 face = anel inteiro; 2 = frente/trás; 4 = frente, trás, esquerda, direita.
    const spans = faces.length === 4 ? [[-135, -45], [45, 135], [135, 225], [-45, 45]]
      : faces.length === 2 ? [[-180, 0], [0, 180]] : [[-180, 180]];
    const arc = (a0, a1) => {
      const r = 44, p = (a) => [50 + r * Math.cos((a * Math.PI) / 180), 50 + r * Math.sin((a * Math.PI) / 180)];
      if (a1 - a0 >= 360) return 'M50 6 A44 44 0 1 1 49.99 6';
      const [x0, y0] = p(a0 + 1.5), [x1, y1] = p(a1 - 1.5);
      return `M${x0} ${y0} A44 44 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
    };
    k.arcs.innerHTML = faces.map((r, i) => {
      const c = r < 0.25 ? 'var(--bad)' : r < 0.5 ? 'var(--warn)' : 'var(--mint)';
      return `<path d="${arc(...spans[i])}" fill="none" stroke="${c}" stroke-width="5" opacity="${(0.25 + 0.75 * Math.max(0, Math.min(1, r))).toFixed(2)}"/>`;
    }).join('');
  };
}
