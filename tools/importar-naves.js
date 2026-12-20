// Gera web/data/ships.json (velocidades, fabricante e classe de silhueta de cada nave)
// a partir da base aberta da comunidade "scunpacked-data" (Star Citizen Wiki), extraída dos arquivos do jogo.
// Uso: npm run naves            (baixa a versão mais recente)
//      npm run naves -- arquivo.json   (usa um ships.json já baixado)
// Rode de novo depois de um patch que mude velocidades ou adicione naves.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE = 'https://raw.githubusercontent.com/StarCitizenWiki/scunpacked-data/master/ships.json';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'web', 'data', 'ships.json');

/** Classe de silhueta a partir de papel, carreira, tamanho e tipo. */
export function classify(s) {
  const role = `${s.Career ?? ''} / ${s.Role ?? ''}`.toLowerCase();
  const has = (...w) => w.some((x) => role.includes(x));
  if (!s.IsSpaceship) return 'ground';
  if ((s.Size ?? 0) >= 6 || has('frigate', 'corvette', 'destroyer', 'carrier')) return 'capital';
  if (has('snub') || (s.Size ?? 0) <= 1) return 'snub';
  if (has('racing')) return 'racer';
  if (has('mining')) return 'miner';
  if (has('salvage', 'recovery')) return 'salvage';
  if (has('bomber')) return 'bomber';
  if (has('light fighter', 'interceptor')) return 'fighter-light';
  if (has('medium fighter', 'heavy fighter', 'stealth fighter')) return (s.Size ?? 0) >= 3 ? 'gunship' : 'fighter-heavy';
  if (has('gunship', 'gun ship', 'dropship', 'interdiction', 'combat / modular')) return 'gunship';
  if (has('freight', 'transport', 'passenger', 'data', 'refuel', 'cargo')) return 'freighter';
  if (has('exploration', 'pathfinder', 'touring', 'expedition', 'science', 'medical', 'reporting', 'generalist', 'starter')) return 'explorer';
  return (s.Size ?? 0) >= 4 ? 'freighter' : 'fighter-light';
}

const round = (n) => (Number.isFinite(n) && n > 0 ? Math.round(n) : undefined);

async function main() {
  const src = process.argv[2];
  let raw;
  if (src) raw = await readFile(src, 'utf8');
  else {
    console.log(`Baixando ${SOURCE} ...`);
    const res = await fetch(SOURCE);
    if (!res.ok) throw new Error(`download falhou: HTTP ${res.status}`);
    raw = await res.text();
  }
  const list = JSON.parse(raw);
  const ships = [];
  for (const s of list) {
    if (!s?.ClassName || s.IsPowerSuit || /_(Display|Template|Unmanned|AI)(_|$)/i.test(s.ClassName)) continue;
    const m = typeof s.Manufacturer === 'object' && !Array.isArray(s.Manufacturer) ? s.Manufacturer : {};
    const ifcs = s.FlightCharacteristics?.IFCS ?? {};
    const scm = round(ifcs.ScmSpeed);
    const ground = round(s.DriveCharacteristics?.Speed?.WheelMaxSpeedMs ?? s.Physics?.MaxVelGround ?? ifcs.MaxSpeed);
    if (!s.IsSpaceship && !s.IsGravlev && !s.IsVehicle) continue;
    ships.push({
      c: s.ClassName,
      n: s.Name,
      m: m.Code && m.Code !== 'UNKN' ? m.Code : s.ClassName.split('_')[0],
      k: classify(s),
      scm: s.IsSpaceship ? scm : undefined,
      boost: s.IsSpaceship ? round(ifcs.BoostSpeedForward) : undefined,
      nav: s.IsSpaceship ? round(ifcs.MaxSpeed) : undefined,
      max: s.IsSpaceship ? undefined : ground,
    });
  }
  ships.sort((a, b) => a.c.localeCompare(b.c));
  await mkdir(dirname(OUT), { recursive: true });
  const body = { source: 'StarCitizenWiki/scunpacked-data (comunidade, não oficial)', generated: new Date().toISOString().slice(0, 10), ships };
  await writeFile(OUT, JSON.stringify(body).replace(/\},\{/g, '},\n{'));
  const n = (k) => ships.filter((s) => s.k === k).length;
  console.log(`${ships.length} naves/veículos gravados em web/data/ships.json`);
  console.log(['capital', 'gunship', 'fighter-heavy', 'fighter-light', 'bomber', 'snub', 'racer', 'freighter', 'miner', 'salvage', 'explorer', 'ground'].map((k) => `${k}:${n(k)}`).join('  '));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e.message); process.exit(1); });
