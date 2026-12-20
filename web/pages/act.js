// ACTIONS — todas as ações que o jogo deixa disparar (ListTriggerableActions), por categoria.
// Use para descobrir os nomes e ligá-los aos botões do painel em config.json → "actions".
export default {
  label: 'ACTIONS',
  title: 'ACTIONS',
  cat: 0,
  mount(el, api) {
    this.k = api.ui.build(el, `<div class="pg-full">
      ${api.ui.tab('ACTIONS')}
      <div class="row pad"><button class="cat-btn" data-k="prev">‹ CAT</button><span class="lbl lg" data-k="cat"></span><button class="cat-btn" data-k="next">CAT ›</button></div>
      <div class="btn-grid pad" data-k="grid"></div></div>`);
    this.k.prev.addEventListener('click', () => this.step(-1, api));
    this.k.next.addEventListener('click', () => this.step(1, api));
    this.render(api);
  },
  step(d, api) {
    const n = this.categories(api).length || 1;
    this.cat = (this.cat + d + n) % n;
    this.render(api);
  },
  categories: (api) => [...new Set([...api.actions.values()].map((a) => a.category))].sort(),
  onActions(api) { this.render(api); },
  render(api) {
    const { ui } = api, k = this.k;
    const cats = this.categories(api);
    k.grid.innerHTML = '';
    if (!cats.length) { ui.text(k.cat, 'Nenhuma ação: ligue Game Telemetry Actions no jogo'); return; }
    this.cat = Math.min(this.cat, cats.length - 1);
    const list = [...api.actions.values()].filter((a) => a.category === cats[this.cat]);
    ui.text(k.cat, `${cats[this.cat].toUpperCase()}  —  ${this.cat + 1}/${cats.length}  —  ${list.length}`);
    for (const a of list) {
      const b = document.createElement('button');
      b.textContent = a.action_name + (a.holdable ? ' ⏵' : '');
      b.addEventListener('click', async () => {
        const r = await api.trigger(a.action_name);
        api.toast(`${a.action_name}: ${r.status}`, r.status !== 'OK');
      });
      k.grid.appendChild(b);
    }
  },
};
