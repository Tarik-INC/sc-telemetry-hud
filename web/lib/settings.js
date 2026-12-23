// Configurações do app desktop (Electron): passphrase da telemetria e endereço do jogo.
// Só existe quando a página roda dentro do app (window.mfdHost, vindo do preload); no navegador, use o config.local.json.
const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; };

let root = null;

export const settingsAvailable = () => !!window.mfdHost;

/** reason: 'missing' (não há passphrase) | 'rejected' (o jogo recusou a salva) | undefined (aberto à mão). */
export async function openSettings({ reason } = {}) {
  if (root || !window.mfdHost) return;
  let cur;
  try { cur = await window.mfdHost.getSettings(); } catch { return; }
  root = el('div', 'picker');
  const box = el('div', 'picker-box');
  const title = el('div', 'tab'); title.append(el('span', '', 'CONFIGURAÇÕES'));

  // Como obter a passphrase no jogo (mesmos passos do README, seção 1).
  const help = el('div', 'cfg-help');
  help.append(el('b', '', 'Como obter a passphrase no Star Citizen'));
  const steps = el('ol');
  for (const t of [
    'Abra o Star Citizen e vá em Options (menu do jogo).',
    'Role até o fim da lista e abra a seção "Comms, FOIP, VR & Head Tracking".',
    'Ative "Game Telemetry" = Yes. Para os botões do MFD dispararem ações (como o trem de pouso), ative também "Game Telemetry Actions" = Yes.',
    'Clique em "Game Telemetry Passphrase": o jogo copia a passphrase para a área de transferência.',
    'Volte aqui, cole no campo abaixo (Ctrl+V) e clique em "Salvar passphrase".',
  ]) steps.append(el('li', '', t));
  help.append(steps);
  help.append(el('p', 'tiny dim', 'A passphrase fica só neste computador e nunca é enviada para fora. Se o jogo gerar uma nova, ou se ela for recusada, repita os passos e cole de novo (tecla S).'));

  // Aviso do motivo, quando o app abriu esta janela sozinho.
  const alert = reason && el('div', 'cfg-alert', reason === 'rejected'
    ? 'O jogo recusou a passphrase salva. Ela muda toda vez que é gerada de novo no jogo: copie a nova e cole abaixo.'
    : 'Ainda não há uma passphrase configurada. Cole abaixo a Game Telemetry Passphrase para conectar ao jogo.');
  const mustEnter = !cur.dev && (reason === 'rejected' || reason === 'missing' || !cur.hasPassphrase);

  const form = el('form', 'cfg');
  const row = (label, ...nodes) => { const d = el('div', 'cfg-row'); d.append(el('span', 'lbl small', label), ...nodes); return d; };

  // Campo da passphrase com o botão de salvar logo ao lado.
  const pass = el('input'); pass.type = 'password'; pass.autocomplete = 'off'; pass.spellcheck = false;
  pass.setAttribute('aria-label', 'Game Telemetry Passphrase');
  pass.placeholder = cur.hasPassphrase && !mustEnter ? '•••••••• (deixe em branco para manter)' : 'Cole a Game Telemetry Passphrase';
  if (mustEnter) pass.required = true;
  const save = el('button', 'scr scr-best cfg-save'); save.type = 'submit'; save.append(el('b', '', 'Salvar passphrase'));
  const group = el('div', 'cfg-group'); group.append(pass, save);
  form.append(row('Game Telemetry Passphrase', group));

  // Endereço do jogo: só precisa mexer se o jogo roda em outro PC.
  const host = el('input'); host.value = cur.gameHost; host.spellcheck = false; host.setAttribute('aria-label', 'Endereço do jogo');
  const port = el('input'); port.type = 'number'; port.min = 1; port.max = 65535; port.value = cur.gamePort; port.setAttribute('aria-label', 'Porta do jogo');
  const adv = el('details', 'cfg-adv');
  adv.append(el('summary', 'lbl small', 'Avançado: endereço do jogo'),
    row('Endereço do jogo', host, el('span', 'tiny dim', '127.0.0.1 se o jogo roda neste PC.')),
    row('Porta do jogo', port));
  form.append(adv);

  const msg = el('p', 'lbl small');
  const skip = el('button', 'picker-skip', 'Cancelar'); skip.type = 'button';
  form.append(msg, skip);

  const close = () => { root?.remove(); root = null; };
  skip.addEventListener('click', close);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (mustEnter && !pass.value.trim()) { msg.textContent = 'Cole a passphrase para conectar ao jogo.'; return; }
    save.disabled = true; msg.textContent = 'Salvando…';
    try {
      await window.mfdHost.saveSettings({ passphrase: pass.value, gameHost: host.value, gamePort: port.value });
      // a janela recarrega sozinha quando a ponte reinicia
    } catch (err) {
      msg.textContent = `Não consegui salvar: ${String(err.message ?? err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')}`;
      save.disabled = false;
    }
  });
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); e.stopPropagation(); });

  box.append(title, ...(alert ? [alert] : []), help, form);
  root.append(box);
  document.body.append(root);
  pass.focus();
}
