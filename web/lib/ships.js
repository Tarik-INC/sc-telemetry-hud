// Base de naves (web/data/ships.json, gerada por tools/importar-naves.js): velocidades, fabricante e
// classe de silhueta de cada nave, achadas pelo class_name que a telemetria envia.
const MAKER_NAMES = {
  'aegis dynamics': 'AEGS', 'anvil aerospace': 'ANVL', 'drake interplanetary': 'DRAK', 'roberts space industries': 'RSI',
  'musashi industrial and starflight concern': 'MISC', 'origin jumpworks': 'ORIG', 'crusader industries': 'CRUS', mirai: 'MRAI',
  'kruger intergalactic': 'KRIG', 'argo astronautics': 'ARGO', esperia: 'ESPR', 'consolidated outland': 'CNOU',
  'gatac manufacture': 'GAMA', "grey's market": 'GLSN', 'greycat industrial': 'GRIN', 'tumbril land systems': 'TMBL',
  aopoa: 'XNAA', 'banu souli': 'BANU', 'vanduul clans': 'VNCL',
};
const PREFIX_CODES = { XIAN: 'XNAA' };

let byClass = new Map();
let byName = new Map();
let list = [];
export const ready = fetch('data/ships.json')
  .then((r) => (r.ok ? r.json() : { ships: [] }))
  .then((d) => {
    list = d.ships ?? [];
    byClass = new Map(list.map((s) => [s.c.toLowerCase(), s]));
    byName = new Map(list.map((s) => [norm(s.n), s]));
  })
  .catch(() => {});

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const cache = new Map();
/** Entrada da base para o veículo da telemetria, ou null. */
export function lookup(v) {
  if (!v?.class_name && !v?.name) return null;
  const key = `${v.class_name}|${v.name}`;
  if (cache.has(key) && list.length) return cache.get(key);
  const cls = String(v.class_name ?? '').toLowerCase();
  let hit = byClass.get(cls) ?? byName.get(norm(v.name)) ?? byName.get(norm(`${v.manufacturer} ${v.name}`)) ?? null;
  if (!hit && cls) { // variante desconhecida: maior prefixo de class_name em comum
    let best = 0;
    for (const s of list) {
      const c = s.c.toLowerCase();
      if ((cls.startsWith(c + '_') || c.startsWith(cls + '_')) && c.length > best) { best = c.length; hit = s; }
    }
  }
  if (list.length) cache.set(key, hit);
  return hit;
}

/** Código do fabricante (AEGS, ANVL, DRAK...) do veículo da telemetria, ou null. */
export function makerCode(v) {
  const e = lookup(v);
  if (e?.m) return e.m;
  const byLabel = MAKER_NAMES[String(v?.manufacturer ?? '').toLowerCase()];
  if (byLabel) return byLabel;
  const p = String(v?.class_name ?? '').split('_')[0].toUpperCase();
  return PREFIX_CODES[p] ?? (Object.values(MAKER_NAMES).includes(p) ? p : null);
}

// Logos em web/logos/ (de The-Star-Citizen-Wikis/star-citizen-assets). Vanduul não tem logo lá.
// O número é o tamanho do SVG no anel (% do painel): a área desenhada varia muito de um logo para outro, então cada um é
// ampliado até quase encostar no mesmo círculo, com um teto para os que já são quase um disco cheio (Grey's Market).
const LOGOS = {
  AEGS: ['aegis', 70], ANVL: ['anvil-aerospace', 68], ARGO: ['argo-astronautics', 81], BANU: ['banu', 77],
  CNOU: ['consolidated-outland', 72], CRUS: ['crusader', 70], DRAK: ['drake', 77], ESPR: ['esperia', 70], GAMA: ['gatac', 71],
  GLSN: ['greys-market', 63], GRIN: ['greycat', 70], KRIG: ['kruger-intergalactic', 70], MISC: ['misc', 81],
  MRAI: ['mirai', 81], ORIG: ['origin', 80], RSI: ['rsi', 73], TMBL: ['tumbril', 82], XNAA: ['aopoa', 71],
};

/** Logo do fabricante do veículo, { url, size } (size em %), ou null se não houver. */
export function logoFor(v) {
  const l = LOGOS[makerCode(v)];
  return l ? { url: `logos/sc-logo-${l[0]}.svg`, size: l[1] } : null;
}
