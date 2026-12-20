// SYSTEM STATUS — painel da nave com anel de escudos, estado dos sistemas (annunciators), velocidade e defesa.
import { mountShip } from '../lib/ship.js';

const SYSTEMS = [['pwr', 'POWER', '⚡'], ['wpn', 'WEAPONS', '▦'], ['thr', 'THRUST', '▭'], ['shld', 'SHIELDS', '⛉'], ['cool', 'COOLING', '❄'], ['qdrv', 'Q-DRIVE', '⊕'], ['radr', 'RADAR', '◔']];
const BADGE = {
  ANNUNCIATOR_STATE_NOMINAL: ['OK', 'badge ok', ''],
  ANNUNCIATOR_STATE_OFF: ['OFF', 'badge off', 'off'],
  ANNUNCIATOR_STATE_MINOR_ON: ['CHECK', 'badge warn', 'warn'],
  ANNUNCIATOR_STATE_MINOR_FLASHING: ['CHECK', 'badge warn blink', 'warn'],
  ANNUNCIATOR_STATE_MAJOR_ON: ['FAIL', 'badge bad', 'bad'],
  ANNUNCIATOR_STATE_MAJOR_FLASHING: ['FAIL', 'badge bad blink', 'bad'],
};

export default {
  label: 'STATUS',
  title: 'SYSTEM STATUS',
  mount(el, api) {
    const { ui } = api;
    this.k = ui.build(el, `
      <div class="pg-status">
        <div data-k="ship"></div>
        <div class="sys-col">
          ${ui.tab('SYSTEM STATUS')}
          ${SYSTEMS.map(([key, l, ic]) => `<div class="sys-row" data-k="r_${key}"><span class="caret">›</span><span class="ok">${ic}</span><span class="lbl grow">${l}</span><span class="badge" data-k="b_${key}"></span></div>`).join('')}
        </div>
        <div class="panel pad combat">
          <div class="row"><span class="lbl">VELOCITY</span><span class="ok lg">◕</span></div>
          <div><span class="xl" data-k="spd"></span><span class="unit lbl">m/s</span></div>
          <div class="scale" data-k="scale"></div>
          <div class="tab plain"><span>COUNTERMEASURES</span></div>
          <div class="row cm"><span class="lbl lg">✺ DECOY</span><span class="v lg" data-k="decoy"></span><span class="lbl lg">≋ NOISE</span><span class="v lg" data-k="noise"></span></div>
          <div class="row"><span class="lbl small">▦ WEAPONS</span><span class="v" data-k="wpn"></span></div>
          <div class="row" style="margin-top:.4em"><span class="lbl">SHIELD</span><span class="v" data-k="sh"></span></div>
          <div class="bar" data-k="shBar"><i></i></div>
          <div class="row" style="margin-top:.5em"><span class="lbl lg">HULL</span><span class="v xl2" data-k="hull"></span></div>
          <div class="bar white" data-k="hullBar"><i></i></div>
        </div>
      </div>`);
    this.ship = mountShip(this.k.ship, 'ring');
  },
  update(f, { ui, shipProfile }) {
    const k = this.k, v = f?.vehicle?.state, w = f?.weapons;
    this.ship(f);
    for (const [key] of SYSTEMS) {
      const [txt, cls, row] = BADGE[v?.annunciators?.[key]] ?? ['—', 'badge off', 'off'];
      ui.text(k['b_' + key], txt);
      ui.cls(k['b_' + key], cls);
      ui.cls(k['r_' + key], `sys-row ${row}`);
    }
    const i = v?.flight?.instruments;
    ui.text(k.spd, i ? ui.num(i.speed) : '—');
    ui.speedScale(k.scale, i?.speed, shipProfile(v));
    const cm = (type) => w?.countermeasures?.filter((c) => c.type === type).reduce((s, c) => s + (c.amount ?? 0), 0);
    ui.text(k.decoy, w ? cm('COUNTERMEASURE_TYPE_DECOY') : '—');
    ui.text(k.noise, w ? cm('COUNTERMEASURE_TYPE_NOISE') : '—');
    const list = w?.weapons ?? [];
    ui.text(k.wpn, w ? `${list.filter((x) => x.ready_to_fire).length} / ${list.length} READY` : '—');
    ui.text(k.sh, v?.shields ? ui.pct(v.shields.level) : 'N/A');
    ui.bar(k.shBar, v?.shields?.level, { warnBelow: 0.5, badBelow: 0.25 });
    ui.text(k.hull, ui.pct(v?.health));
    ui.bar(k.hullBar, v?.health, { warnBelow: 0.5, badBelow: 0.25 });
  },
};
