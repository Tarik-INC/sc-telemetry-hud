// NAVIGATION — viagem quântica (destino, distância, velocidade, tempos, progresso) e contrato rastreado.
export default {
  label: 'NAV',
  title: 'NAVIGATION',
  mount(el, api) {
    const { ui } = api;
    this.trip = null;
    this.k = ui.build(el, `
      <div class="pg-nav">
        <div class="nav-main">
          ${ui.tab('NAVIGATION')}
          <div class="cell nav-big"><span class="lbl">Quantum destination</span> <span data-k="dest"></span></div>
          <div class="cell nav-big"><span class="lbl">Distance remaining</span> <span data-k="rem"></span>
            <div class="tiny"><span class="lbl">Quantum speed</span> <span data-k="qspd"></span></div></div>
          <div class="nav-split">
            <div class="cell"><span class="lbl">ELAPSED</span> <span data-k="elapsed"></span></div>
            <div class="cell"><span class="lbl">Time to arrival</span> <span data-k="eta"></span></div>
          </div>
        </div>
        <div class="nav-side">
          <div class="cell">
            <div class="row"><span class="lbl lg">QUANTUM DRIVE</span><span class="lg" data-k="qst"></span></div>
            <div class="row" style="margin-top:.3em"><span class="lbl small">SPOOL</span><span class="ok" data-k="sp"></span></div><div class="bar" data-k="spBar"><i></i></div>
            <div class="row" style="margin-top:.3em"><span class="lbl small">CALIBRATION</span><span class="ok" data-k="cal"></span></div><div class="bar" data-k="calBar"><i></i></div>
            <div class="row" style="margin-top:.3em"><span class="lbl small">QT FUEL</span><span class="ok" data-k="qf"></span></div><div class="bar" data-k="qfBar"><i></i></div>
          </div>
          <div class="cell"><span class="lbl">Mission</span> <span data-k="mission"></span><div class="tiny dim" data-k="mmeta"></div></div>
          <div class="cell"><span class="lbl">Current objective</span> <span data-k="obj"></span></div>
        </div>
        <div class="cell nav-prog"><div><span class="lbl">Quantum travel progress</span> <span data-k="prog"></span></div><div class="bar" data-k="progBar"><i></i></div></div>
      </div>`);
  },
  update(f, { ui }) {
    const k = this.k, v = f?.vehicle?.state, q = v?.quantum_travel;
    const state = q ? ui.enumName(q.state, 'QUANTUM_TRAVEL_STATE_') : 'NO DRIVE';
    ui.text(k.qst, state);
    k.qst.className = `lg ${state === 'TRAVELING' || state === 'ALIGNING' ? 'ok' : 'bad'}`;
    ui.text(k.sp, ui.pct(q?.spool_ratio)); ui.bar(k.spBar, q?.spool_ratio);
    ui.text(k.cal, ui.pct(q?.calibration_ratio)); ui.bar(k.calBar, q?.calibration_ratio);
    const qf = v?.flight?.instruments?.quantum_fuel;
    ui.text(k.qf, ui.pct(qf)); ui.bar(k.qfBar, qf, { warnBelow: 0.25, badBelow: 0.1 });

    // Viagem: guarda o início para calcular tempo decorrido, velocidade e progresso.
    const now = f?.header?.game_time_unix_ms ?? Date.now();
    const rem = q?.remaining_distance_m;
    if (state === 'TRAVELING' && rem !== undefined) {
      if (!this.trip || rem > this.trip.total) this.trip = { start: now, total: rem, last: { t: now, d: rem }, speed: undefined };
      const dt = (now - this.trip.last.t) / 1000;
      if (dt >= 0.5) { this.trip.speed = (this.trip.last.d - rem) / dt; this.trip.last = { t: now, d: rem }; }
    } else if (state !== 'TRAVELING') this.trip = null;
    const t = this.trip;
    ui.text(k.dest, q?.destination?.display_name ?? '—');
    ui.text(k.rem, rem === undefined ? '—' : ui.dist(rem));
    ui.text(k.qspd, t?.speed ? `${ui.num(t.speed / 1000)} km/s` : '—');
    ui.text(k.elapsed, t ? ui.duration((now - t.start) / 1000) : '—');
    ui.text(k.eta, q?.eta_seconds === undefined ? '—' : ui.duration(q.eta_seconds));
    const p = t && t.total ? 1 - rem / t.total : undefined;
    ui.text(k.prog, p === undefined ? '—' : ui.pct(p));
    ui.bar(k.progBar, p ?? 0);

    const d = f?.actor?.state?.tracked_contract?.details;
    ui.text(k.mission, d?.title ?? '—');
    const left = d?.ends_at_unix_ms ? (d.ends_at_unix_ms - now) / 1000 : undefined;
    ui.text(k.mmeta, d ? `${d.giver_name ? d.giver_name + ' — ' : ''}${d.objectives_completed ?? 0}/${d.objectives_total ?? 0}${left !== undefined ? ' — ' + ui.duration(left) : ''}` : '');
    ui.text(k.obj, d?.current_objective?.text ?? '—');
  },
};
