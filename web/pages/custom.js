// USER — seus botões, definidos em config.json → "custom".
export default {
  label: 'USER',
  title: 'USER PANEL',
  mount(el, api) {
    this.k = api.ui.build(el, `<div class="pg-full">${api.ui.tab('USER PANEL')}<div class="btn-grid pad" data-k="grid"></div><p class="lbl pad" data-k="hint"></p></div>`);
    this.buttons = [];
    for (const b of api.config.custom ?? []) {
      const btn = document.createElement('button');
      btn.textContent = b.label;
      btn.addEventListener('click', async () => {
        const r = await api.trigger(b.action, b.holdMs);
        api.toast(`${b.label}: ${r.status}`, r.status !== 'OK');
      });
      this.k.grid.appendChild(btn);
      this.buttons.push([btn, b.action]);
    }
    if (!this.buttons.length) api.ui.text(this.k.hint, 'Adicione botões em config.json → "custom".');
    this.onActions(api);
  },
  onActions(api) { for (const [btn, action] of this.buttons ?? []) btn.disabled = !api.hasAction(action); },
};
