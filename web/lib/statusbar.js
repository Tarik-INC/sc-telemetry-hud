// Barra de status fixa (parte de baixo da tela): controles de voo, alarmes, altitude, lei, rádio (com o local), saldo e rede.
import * as ui from './ui.js';
import { mountPlayer } from './player.js';

const EVENT_TEXT = {
  GAME_EVENT_TYPE_ACTOR_SPAWN: 'Spawned', GAME_EVENT_TYPE_ACTOR_DEAD: 'Pilot dead', GAME_EVENT_TYPE_ACTOR_ENTER_SEAT: 'Entered seat',
  GAME_EVENT_TYPE_ACTOR_LEAVE_SEAT: 'Left seat', GAME_EVENT_TYPE_ACTOR_RESPAWN: 'Respawned', GAME_EVENT_TYPE_ACTOR_DOWNED: 'Pilot downed',
};
const ANN_NAMES = { pwr: 'POWER', wpn: 'WEAPONS', thr: 'THRUST', shld: 'SHIELDS', cool: 'COOLING', qdrv: 'Q-DRIVE', radr: 'RADAR', prox: 'PROXIMITY', hit: 'HIT', misl: 'MISSILE' };

let k;
let player;
let lastEvent = null;

export default {
  mount(el, api) {
    el.innerHTML = `
      <div class="sb">
        <div class="sb-tg">${ui.toggle('cpl', 'COUPLED', { icon: '⛓', control: 'coupled' })}${ui.toggle('cru', 'CRUISE', { icon: '◔', control: 'cruise' })}</div>
        <div class="sb-gear">
          <div class="tgl sb-mini" data-control="gear" data-k="gear"><span class="tiny lbl">GEAR</span><span class="tiny v" data-k="gearSt"></span></div>
          <div class="sb-mini dimbox"><span class="tiny lbl">VTOL</span> <span class="tiny v" data-k="vtol"></span></div>
        </div>
        <div class="tgl sb-mode" data-control="mode" data-k="mode"><span data-k="modeTxt"></span><span>MODE</span></div>
        <div class="sb-ann" data-k="ann">
          <div class="chk" data-k="hit"><i></i>HIT</div><div class="chk small" data-k="misl"><i></i>MISL</div><div class="chk small" data-k="prox"><i></i>PROX</div>
        </div>
        <div class="sb-alt panel">
          <div class="sb-live tiny ok" data-k="live"></div>
          <div><div class="lbl tiny">ALTITUDE</div><div class="v lg" data-k="alt"></div></div>
          <div><div class="lbl tiny">RADAR ALT</div><div class="v lg" data-k="ralt"></div></div>
        </div>
        <div class="sb-law panel">
          <div class="sb-arm"><div class="lbl tiny">⛉ ARMISTICE</div><div class="v lg" data-k="arm"></div></div>
          <div><div class="lbl tiny">CRIME STAT</div><div class="v lg" data-k="cs"></div></div>
        </div>
        <div class="sb-radio panel" data-k="radio"></div>
        <div class="sb-feed panel small v" data-k="feed"></div>
        <div class="sb-bal panel row"><span class="lbl">BALANCE</span><span class="v lg" data-k="bal"></span></div>
        <div class="sb-net panel">
          <div><div class="lbl tiny">FEED</div><div class="v" data-k="hz"></div></div>
          <div><div class="lbl tiny">SERVER</div><div class="ok" data-k="sfps"></div></div>
          <div><div class="lbl tiny">PING</div><div class="v" data-k="ping"></div></div>
          <div><div class="lbl tiny">LOCAL</div><div class="v" data-k="clock"></div></div>
        </div>
      </div>`;
    k = ui.refs(el);
    player = mountPlayer(k.radio);
  },

  update(f, api) {
    const v = f?.vehicle?.state, s = v?.flight?.settings, st = v?.flight?.state, i = v?.flight?.instruments;
    ui.setToggle(k.cpl, k.cplSt, s?.ifcs_coupled ? s.ifcs_coupled.active : undefined);
    ui.setToggle(k.cru, k.cruSt, s?.ifcs_cruise_mode ? s.ifcs_cruise_mode.active : undefined);
    const gear = st?.gear ? ui.enumName(st.gear, 'VEHICLE_COMPONENT_DEPLOYMENT_STATE_') : '—';
    ui.text(k.gearSt, gear === 'DEPLOYED' ? 'DOWN' : gear === 'RETRACTED' ? 'UP' : gear);
    k.gear.classList.toggle('on', gear === 'DEPLOYED');
    ui.text(k.vtol, st?.vtol ? ui.enumName(st.vtol, 'VEHICLE_COMPONENT_DEPLOYMENT_STATE_') : '—');
    const mm = v?.master_mode;
    ui.text(k.modeTxt, mm ? ui.enumName(mm.mode, 'VEHICLE_MASTER_MODE_').replace('NAVIGATION', 'NAV').replace('STEALTH', 'STLH') : '—');
    // SCM é o modo de voo normal (apagado); o destaque é para o NAV.
    k.mode.classList.toggle('on', !!mm?.mode?.endsWith('NAVIGATION'));
    k.mode.classList.toggle('spool', !!mm && !mm.spooled);

    const ann = v?.annunciators ?? {};
    for (const key of ['hit', 'misl', 'prox']) {
      const a = ann[key] ?? '';
      ui.cls(k[key], `chk${key === 'hit' ? '' : ' small'}${a.includes('MAJOR') ? ' major' : a.includes('MINOR') ? ' minor' : ''}${a.endsWith('FLASHING') ? ' blink' : ''}`);
    }

    ui.text(k.live, api.mock ? 'SIM — Online' : 'LIVE — Online');
    ui.text(k.alt, i ? ui.dist(i.altitude ?? 0) : '—');
    ui.text(k.ralt, i ? ui.radarAlt(i.radar_altitude) : '—');

    const a = f?.actor?.state;
    const loc = a?.location;
    ui.text(k.arm, loc ? (loc.armistice_zone ? 'IN' : 'OUT') : '—');
    ui.text(k.cs, a ? a.crime_stat ?? 0 : '—');
    k.cs.className = 'lg ' + (a?.crime_stat ? 'bad' : 'v');
    const h = loc?.hierarchy ?? [];
    // A localização virou uma linha pequena no topo do painel de rádio.
    const place = h.length ? (h.length > 1 ? `${h[0].display_name} - ${h[h.length - 1].display_name}` : h[0].display_name) : '';
    player?.setLocation(h.length ? `${place} — ${loc?.jurisdiction?.display_name ?? 'Ungoverned'}` : '');
    ui.text(k.bal, a ? `${ui.num(a.uec_balance)} aUEC` : '—');

    // Feed de falhas: alarme mais grave, senão o último evento.
    const ev = f?.events?.events?.at(-1);
    if (ev) lastEvent = { text: EVENT_TEXT[ev.type] ?? ev.type, at: Date.now() };
    const major = Object.entries(ann).find(([, x]) => String(x).includes('MAJOR'));
    const minor = Object.entries(ann).find(([, x]) => String(x).includes('MINOR'));
    const fault = major ?? minor;
    let feed = 'No fault feed —';
    if (fault) feed = `${major ? '⚠ MAJOR' : '△ MINOR'} — ${ANN_NAMES[fault[0]] ?? fault[0].toUpperCase()}`;
    else if (lastEvent && Date.now() - lastEvent.at < 10000) feed = lastEvent.text;
    ui.text(k.feed, feed);
    k.feed.classList.toggle('warn', !!minor && !major);
    k.feed.classList.toggle('bad', !!major);

    const d = f?.game?.debug;
    ui.text(k.hz, `${api.feedHz} Hz`);
    ui.text(k.sfps, d?.server ? `${ui.num(d.server.fps, 1)} FPS` : '—');
    ui.text(k.ping, d?.network ? `${ui.num(d.network.ping_ms, 1)} ms` : '—');
    ui.text(k.clock, new Date().toLocaleTimeString('pt-BR', { hour12: false }));
  },
};
