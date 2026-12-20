// DEBUG — desempenho do jogo e da rede (precisa de Game Telemetry Debug Info = Yes).
export default {
  label: 'DEBUG',
  title: 'DEBUG',
  mount(el, { ui }) {
    const cell = (k, l) => `<div class="cell"><div class="lbl">${l}</div><div class="xl" data-k="${k}"></div></div>`;
    this.k = ui.build(el, `<div class="pg-full">${ui.tab('PERFORMANCE')}
      <div class="dbg-grid">
      ${cell('fps', 'CLIENT FPS')}${cell('ft', 'FRAME ms')}${cell('gpu', 'GPU ms')}${cell('vram', 'VRAM GB')}
      ${cell('main', 'MAIN ms')}${cell('rt', 'RENDER ms')}${cell('ping', 'PING ms')}${cell('sfps', 'SERVER FPS')}
      </div><p class="lbl pad" data-k="hint"></p></div>`);
  },
  update(f, { ui }) {
    const k = this.k, d = f?.game?.debug;
    ui.text(k.hint, d ? `frame #${f?.header?.sequence ?? '—'}` : 'Ligue Game Telemetry Debug Info no jogo para ver estes dados.');
    ui.text(k.fps, ui.num(d?.fps));
    ui.text(k.ft, ui.num(d?.frame_time_ms, 1));
    ui.text(k.gpu, ui.num(d?.gpu_ms, 1));
    ui.text(k.main, ui.num(d?.main_thread_ms, 1));
    ui.text(k.rt, ui.num(d?.render_thread_ms, 1));
    ui.text(k.vram, d?.vram ? `${ui.num(d.vram.used_mb / 1024, 1)}/${ui.num(d.vram.budget_mb / 1024, 1)}` : '—');
    ui.text(k.ping, ui.num(d?.network?.ping_ms));
    ui.text(k.sfps, ui.num(d?.server?.fps, 1));
  },
};
