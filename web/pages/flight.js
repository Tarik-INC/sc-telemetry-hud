// FLIGHT — velocidade, rumo, densidade do ar, altitudes, V/S, combustível e assistências de voo.
import { mountShip } from '../lib/ship.js';

export default {
  label: 'FLIGHT',
  title: 'FLIGHT',
  mount(el, api) {
    const { ui } = api;
    this.k = ui.build(el, `
      <div class="pg-flight">
        <div data-k="ship"></div>
        <div class="fl-grid">
          <div class="cell c-vel">
            <div class="row"><span class="lbl">VELOCITY</span><span class="ok lg">◕</span></div>
            <div><span class="xl" data-k="spd"></span><span class="unit lbl">m/s</span></div>
            <div class="scale" data-k="scale"></div>
          </div>
          <div class="cell c-hdg"><div class="lbl">HEADING</div><div class="xl" data-k="hdg"></div></div>
          <div class="cell row"><span class="lbl lg">AIR DENSITY</span><span class="lg" data-k="rho"></span></div>
          <div class="cell row"><span class="lbl lg">ALTITUDE</span><span class="lg" data-k="alt"></span></div>
          <div class="cell row"><span class="lbl lg">V/S</span><span class="lg" data-k="vs"></span></div>
          <div class="cell row"><span class="lbl lg">RADAR ALT</span><span class="lg" data-k="ralt"></span></div>
          <div class="cell"><div class="row"><span class="lbl">HYDROGEN</span><span class="ok" data-k="h2"></span></div><div class="bar" data-k="h2Bar"><i></i></div></div>
          <div class="cell"><div class="row"><span class="lbl">QT FUEL</span><span class="ok" data-k="qf"></span></div><div class="bar" data-k="qfBar"><i></i></div></div>
        </div>
        <div class="fl-tg">
          ${ui.toggle('esp', 'ESP', { icon: '⌖', control: 'esp' })}
          ${ui.toggle('gs', 'G-SAFE', { icon: '⌖', control: 'gsafe' })}
          ${ui.toggle('lim', 'LIMITER', { icon: '◇', control: 'limiter' })}
          ${ui.toggle('door', 'DOORS', { icon: '▤', control: 'doors' })}
        </div>
      </div>`);
    this.ship = mountShip(this.k.ship, 'hull');
  },
  update(f, { ui, shipProfile }) {
    const k = this.k, v = f?.vehicle?.state, i = v?.flight?.instruments, s = v?.flight?.settings;
    this.ship(f);
    ui.text(k.spd, i ? ui.num(i.speed) : '—');
    ui.speedScale(k.scale, i?.speed, shipProfile(v));
    ui.text(k.hdg, i ? `${ui.num(i.heading)}°` : '—');
    ui.text(k.rho, i ? `${ui.num(i.atmospheric_density ?? 0, 2)} kg/m³` : '—');
    ui.text(k.alt, i ? ui.dist(i.altitude ?? 0) : '—');
    ui.text(k.ralt, i ? ui.dist(i.radar_altitude ?? 0) : '—');
    ui.text(k.vs, i ? `${ui.num(i.vertical_speed_indicator ?? 0, 1)} m/s` : '—');
    ui.text(k.h2, ui.pct(i?.hydrogen_fuel, 1));
    ui.bar(k.h2Bar, i?.hydrogen_fuel, { warnBelow: 0.25, badBelow: 0.1 });
    ui.text(k.qf, ui.pct(i?.quantum_fuel));
    ui.bar(k.qfBar, i?.quantum_fuel, { warnBelow: 0.25, badBelow: 0.1 });
    const av = (a) => (a?.enabled ? a.active : undefined);
    ui.setToggle(k.esp, k.espSt, av(s?.ifcs_esp));
    ui.setToggle(k.gs, k.gsSt, av(s?.ifcs_g_safe));
    ui.setToggle(k.lim, k.limSt, av(s?.ifcs_speed_limiter));
    const d = v?.doors;
    ui.setToggle(k.door, k.doorSt, d ? d.open_state?.endsWith('OPENED') : undefined, 'OPEN', d?.lock_state?.endsWith('LOCKED') ? 'LOCKED' : 'CLOSED');
  },
};
