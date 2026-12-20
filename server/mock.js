// Fonte simulada: gera frames parecidos com os do jogo para desenvolver o MFD sem o Star Citizen aberto.
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';

// Nave simulada: MOCK_SHIP=<class_name> (ex.: DRAK_Cutlass_Black), "anvil" (F8C) ou "tour" (troca de nave a cada 8 s).
const MAKERS = { AEGS: 'Aegis Dynamics', ANVL: 'Anvil Aerospace', DRAK: 'Drake Interplanetary', RSI: 'Roberts Space Industries', MISC: 'Musashi Industrial and Starflight Concern', ORIG: 'Origin Jumpworks', CRUS: 'Crusader Industries', MRAI: 'Mirai', KRIG: 'Kruger Intergalactic', ARGO: 'Argo Astronautics', ESPR: 'Esperia', CNOU: 'Consolidated Outland', GAMA: 'Gatac Manufacture', GLSN: "Grey's Market", GRIN: 'Greycat Industrial', TMBL: 'Tumbril Land Systems', XNAA: 'Aopoa', BANU: 'Banu Souli', VNCL: 'Vanduul Clans' };
const TOUR = ['AEGS_Gladius', 'ANVL_Lightning_F8C', 'DRAK_Cutlass_Black', 'RSI_Constellation_Taurus', 'MISC_Prospector', 'ORIG_600i', 'CRUS_Starfighter_Ion', 'DRAK_Vulture', 'AEGS_Idris_P', 'MRAI_Pulse', 'ARGO_MOLE', 'TMBL_Cyclone', 'ANVL_Arrow', 'MISC_Hull_C', 'KRIG_P52_Merlin', 'ESPR_Talon', 'CNOU_Mustang_Alpha', 'GAMA_Syulen', 'XNAA_SanTokYai', 'BANU_Defender', 'MISC_Razor', 'AEGS_Eclipse'];
let db = [];
try { db = JSON.parse(readFileSync(new URL('../web/data/ships.json', import.meta.url), 'utf8')).ships ?? []; } catch { /* sem base */ }
function mockShip(t) {
  const want = process.env.MOCK_SHIP === 'anvil' ? 'ANVL_Lightning_F8C'
    : process.env.MOCK_SHIP === 'tour' ? TOUR[Math.floor(t / 8) % TOUR.length]
    : process.env.MOCK_SHIP || 'AEGS_Gladius';
  const e = db.find((s) => s.c.toLowerCase() === want.toLowerCase()) ?? { c: want, n: want, m: want.split('_')[0], k: 'fighter-light' };
  const manufacturer = MAKERS[e.m] ?? '';
  return { name: e.n, class_name: e.c, manufacturer, type: e.k === 'ground' ? 'VEHICLE_TYPE_GROUND' : 'VEHICLE_TYPE_SPACESHIP' };
}

const ACTIONS = [
  ['v_toggle_landing_system', 'spaceship_general'],
  ['v_deploy_landing_system', 'spaceship_general'],
  ['v_master_mode_set_scm', 'spaceship_general'],
  ['v_master_mode_set_stealth', 'spaceship_general'],
  ['v_ifcs_reset_gmeter_max', 'spaceship_flight'],
  ['v_invoke_ping', 'spaceship_radar', true],
].map(([action_name, category, holdable = false]) => ({ action_name, category, holdable }));

const QT_STATES = ['QUANTUM_TRAVEL_STATE_IDLE', 'QUANTUM_TRAVEL_STATE_ALIGNING', 'QUANTUM_TRAVEL_STATE_TRAVELING', 'QUANTUM_TRAVEL_STATE_COOLDOWN'];

export class MockTelemetry extends EventEmitter {
  constructor() {
    super();
    this.actions = ACTIONS;
    this.seq = 0;
    this.gear = 'VEHICLE_COMPONENT_DEPLOYMENT_STATE_DEPLOYED';
    this.mode = 'VEHICLE_MASTER_MODE_NAVIGATION';
    this.gPeak = 1;
  }

  start() {
    this.emit('status', { state: 'connected', detail: 'MODO SIMULADO' });
    this.emit('actions', this.actions);
    const t0 = Date.now();
    this.timer = setInterval(() => this.emit('frame', this.#frame((Date.now() - t0) / 1000)), 50);
  }

  stop() { clearInterval(this.timer); }

  async trigger(name) {
    if (!this.actions.some((a) => a.action_name === name)) return { status: 'UNKNOWN_ACTION', message: '' };
    if (name === 'v_toggle_landing_system' || name === 'v_deploy_landing_system') {
      this.gear = this.gear.endsWith('DEPLOYED') && name === 'v_toggle_landing_system'
        ? 'VEHICLE_COMPONENT_DEPLOYMENT_STATE_RETRACTED'
        : 'VEHICLE_COMPONENT_DEPLOYMENT_STATE_DEPLOYED';
    }
    if (name === 'v_master_mode_set_scm') this.mode = this.mode.endsWith('SCM') ? 'VEHICLE_MASTER_MODE_NAVIGATION' : 'VEHICLE_MASTER_MODE_SCM';
    if (name === 'v_master_mode_set_stealth') this.mode = 'VEHICLE_MASTER_MODE_STEALTH';
    if (name === 'v_ifcs_reset_gmeter_max') this.gPeak = 1;
    return { status: 'OK', message: '' };
  }

  #frame(t) {
    const speed = 180 + 120 * Math.sin(t / 6);
    const g = 1 + 2.5 * Math.abs(Math.sin(t / 3));
    this.gPeak = Math.max(this.gPeak, g);
    const qtPhase = Math.floor(t / 8) % 4;
    const qt = QT_STATES[qtPhase];
    const avail = (enabled, active) => ({ enabled, active });
    const ann = (i) => ['ANNUNCIATOR_STATE_NOMINAL', 'ANNUNCIATOR_STATE_MINOR_FLASHING', 'ANNUNCIATOR_STATE_MAJOR_ON', 'ANNUNCIATOR_STATE_OFF'][i];
    const loc = (id, display_name) => ({ id, display_name });
    return {
      header: { sequence: ++this.seq, game_time_unix_ms: Date.now() },
      game: { state: 'GAME_STATE_IN_GAME', debug: { fps: 72 + 8 * Math.sin(t), frame_time_ms: 13.9, main_thread_ms: 9.1, render_thread_ms: 7.4, gpu_ms: 11.2, vram: { used_mb: 9200, budget_mb: 12000 }, network: { ping_ms: 160 + 5 * Math.sin(t / 4), packet_loss_percent: 0 }, server: { fps: 13 + Math.sin(t / 7) } } },
      vehicle: {
        state: {
          ...mockShip(t),
          lights_enabled: Math.floor(t / 10) % 2 === 0,
          health: 0.86,
          doors: { open_state: 'DOOR_OPEN_STATE_CLOSED', lock_state: 'DOOR_LOCK_STATE_LOCKED' },
          annunciators: { pwr: ann(0), wpn: ann(this.mode.endsWith('SCM') ? 0 : 1), thr: ann(0), shld: ann(Math.floor(t / 5) % 2), cool: ann(0), qdrv: ann(0), radr: ann(0), prox: ann(t % 20 > 17 ? 1 : 0), hit: ann(0), misl: ann(t % 30 > 27 ? 2 : 0) },
          flight: {
            state: { is_landed: false, gear: this.gear },
            settings: {
              ifcs_coupled: avail(true, true), ifcs_esp: avail(true, true), ifcs_gravity_compensation: avail(true, true),
              ifcs_g_safe: avail(true, true), ifcs_cruise_mode: avail(true, false), ifcs_speed_limiter: avail(true, true),
              ifcs_proximity_assist: avail(true, true), ifcs_stability: avail(true, true), ifcs_core: avail(true, true),
            },
            instruments: {
              speed, hydrogen_fuel: 0.72 - (t % 600) / 1200, quantum_fuel: 0.55,
              g_meter: { current: g, max: this.gPeak },
              boost: { engaged: Math.sin(t / 2) > 0.7, output: Math.max(0, Math.sin(t / 2)), reserves: 0.5 + 0.5 * Math.cos(t / 9), critical: false },
              altitude: 2400 + 800 * Math.sin(t / 11), radar_altitude: 1200 + 600 * Math.sin(t / 11),
              vertical_speed_indicator: 70 * Math.cos(t / 11), atmospheric_density: 0.9, heading: (t * 12) % 360,
            },
          },
          power: { powerplants: true, engines: true, weapons: this.mode.endsWith('SCM'), coolers: true, life_support: true, gravity_generators: true, sensors: true, shield_generators: true, shield_emitters: !this.mode.endsWith('STEALTH') },
          shields: { level: 0.8, faces: [0.9, 0.6 + 0.3 * Math.sin(t), 0.75, 0.8] },
          master_mode: { mode: this.mode, spooled: (t % 6) > 1 },
          quantum_travel: {
            state: qt, spool_ratio: Math.min(1, (t % 8) / 4), calibration_ratio: Math.min(1, (t % 8) / 6),
            ...(qtPhase === 1 || qtPhase === 2 ? { destination: loc('ArcCorp', 'ArcCorp') } : {}),
            ...(qtPhase === 2 ? { eta_seconds: 8 - (t % 8), remaining_distance_m: (8 - (t % 8)) * 2.1e8 } : {}),
          },
        },
      },
      weapons: {
        preset_index: 0, preset_name: 'All Weapons', settings: { gimbals_locked: false, staggered_fire: true },
        weapons: [
          { name: 'CF-227 Badger Repeater', is_powered: this.mode.endsWith('SCM'), ready_to_fire: this.mode.endsWith('SCM'), contained_in_preset: true },
          { name: 'CF-227 Badger Repeater', is_powered: this.mode.endsWith('SCM'), ready_to_fire: this.mode.endsWith('SCM'), contained_in_preset: true },
          { name: 'M5A Laser Cannon', is_powered: this.mode.endsWith('SCM'), ready_to_fire: false, contained_in_preset: false },
        ],
        countermeasures: [{ type: 'COUNTERMEASURE_TYPE_DECOY', amount: 24 }, { type: 'COUNTERMEASURE_TYPE_NOISE', amount: 6 }],
      },
      actor: {
        vitals: {
          health: { current: 92, max: 100 }, oxygen: { current: 98, max: 100 }, hunger: { current: 61, max: 100 },
          thirst: { current: 44, max: 100 }, body_temperature: { current: 36.8, max: 42 }, heart_rate: 72 + 30 * Math.abs(Math.sin(t / 3)),
          gravity: 0, pressure: 1,
        },
        state: {
          locomotion: 'ACTOR_LOCOMOTION_STATE_SEATED', crew_role: 'ACTOR_CREW_ROLE_PILOT', seat_name: 'Pilot Seat',
          uec_balance: 1234567, operator_mode: 'ACTOR_OPERATOR_MODE_FLIGHT', crime_stat: 0, player_name: 'Pilot',
          location: { hierarchy: [loc('Stanton', 'Stanton'), loc('Hurston', 'Hurston'), loc('Lorville', 'Lorville')], jurisdiction: loc('Hurston', 'Hurston Dynamics'), armistice_zone: false },
          tracked_contract: { revision: 3, details: { title: 'Entrega: Lorville → Area18', giver_name: 'Covalex', current_objective: { text: 'Entregue 3/5 caixas em Area18' }, objectives_completed: 2, objectives_total: 5, ends_at_unix_ms: Date.now() + 3.6e6 } },
        },
        environment: { external_temperature: -20, ambient_radiation_rate: 0.01, breathable_atmosphere: false },
      },
      events: t % 15 < 0.05 ? { events: [{ type: 'GAME_EVENT_TYPE_ACTOR_ENTER_SEAT' }] } : undefined,
    };
  }
}
