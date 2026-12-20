// Seletor de monitor: lista as telas do PC e põe o MFD em tela cheia na escolhida.
// Usa a Window Management API do Chrome/Edge (getScreenDetails), que pede permissão uma vez.
const KEY = 'mfd.screen';

const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; };

function screenId(s) { return `${s.label || ''}|${s.left},${s.top}|${s.width}x${s.height}`; }

async function goFullscreen(screen) {
  try {
    await document.documentElement.requestFullscreen(screen ? { screen } : undefined);
    if (screen) localStorage.setItem(KEY, screenId(screen));
    close();
  } catch (e) {
    console.error(e);
    status(`Não consegui abrir em tela cheia: ${e.message}`);
  }
}

let root, list, msg;
function status(t) { if (msg) msg.textContent = t; }
function close() { root?.remove(); root = null; }

// App desktop (Electron): o processo principal lista e move a janela, sem permissão do navegador.
async function renderNative() {
  let displays = [];
  try { displays = await window.mfdHost.listDisplays(); } catch (e) { status(`Não consegui listar os monitores: ${e.message}`); return; }
  const best = displays.find((d) => d.saved) ?? displays.find((d) => !d.primary) ?? displays[0];
  displays.forEach((d, i) => {
    const b = el('button', `scr${d === best ? ' scr-best' : ''}`);
    b.append(
      el('b', '', `Monitor ${i + 1}${d.primary ? ' — principal' : ''}`),
      el('span', '', `${d.width}×${d.height}${d.label ? ' — ' + d.label : ''}`),
    );
    if (d === best) b.append(el('em', '', d.saved ? 'último usado' : 'sugerido'));
    b.addEventListener('click', async () => {
      try { await window.mfdHost.moveToDisplay(d.id); close(); } catch (e) { status(`Não consegui mover a janela: ${e.message}`); }
    });
    list.append(b);
  });
}

async function render() {
  list.replaceChildren();
  status('');
  if (window.mfdHost) { await renderNative(); return; }
  if (!('getScreenDetails' in window)) {
    status('Este navegador não lista monitores. Arraste esta janela para o monitor desejado e clique abaixo.');
    const b = el('button', 'scr scr-best');
    b.append(el('b', '', 'Tela cheia aqui'), el('span', '', `${screen.width}×${screen.height}`));
    b.addEventListener('click', () => goFullscreen());
    list.append(b);
    return;
  }
  // A permissão "gerenciar janelas" só pode ser pedida num clique. Se já foi dada, lista direto.
  let perm = 'prompt';
  try { perm = (await navigator.permissions.query({ name: 'window-management' })).state; } catch { /* navegador antigo */ }
  if (perm !== 'granted') {
    if (perm === 'denied') status('A permissão de gerenciar janelas foi negada. Libere no ícone à esquerda do endereço, ou use a opção abaixo.');
    const ask = el('button', 'scr scr-best');
    ask.append(el('b', '', 'Mostrar meus monitores'), el('span', '', 'O navegador vai pedir permissão para gerenciar janelas: clique em Permitir'));
    ask.addEventListener('click', async () => {
      try { await window.getScreenDetails(); } catch { /* negado */ }
      render();
    });
    const here = el('button', 'scr');
    here.append(el('b', '', 'Tela cheia nesta janela'), el('span', '', 'Arraste a janela para o monitor antes'));
    here.addEventListener('click', () => goFullscreen());
    list.append(ask, here);
    return;
  }
  const details = await window.getScreenDetails();
  const saved = localStorage.getItem(KEY);
  const screens = [...details.screens].sort((a, b) => a.left - b.left || a.top - b.top);
  // Sugere o salvo; senão, o primeiro que não é o principal (o monitor extra).
  const best = screens.find((s) => screenId(s) === saved) ?? screens.find((s) => !s.isPrimary) ?? screens[0];
  screens.forEach((s, i) => {
    const b = el('button', `scr${s === best ? ' scr-best' : ''}`);
    b.append(
      el('b', '', `Monitor ${i + 1}${s.isPrimary ? ' — principal' : ''}`),
      el('span', '', `${s.width}×${s.height}${s.label ? ' — ' + s.label : ''}`),
    );
    if (s === best) b.append(el('em', '', screenId(s) === saved ? 'último usado' : 'sugerido'));
    b.addEventListener('click', () => goFullscreen(s));
    list.append(b);
  });
  details.addEventListener('screenschange', render);
}

/** Abre o seletor. Fecha sozinho ao entrar em tela cheia. */
export function openScreenPicker() {
  if (root) return;
  root = el('div', 'picker');
  const box = el('div', 'picker-box');
  const title = el('div', 'tab'); title.append(el('span', '', 'SELECIONE O MONITOR'));
  list = el('div', 'picker-list');
  msg = el('p', 'lbl small');
  const skip = el('button', 'picker-skip', 'Continuar sem tela cheia');
  skip.addEventListener('click', close);
  const hint = el('p', 'tiny dim', 'Tecla M reabre este seletor — F alterna tela cheia');
  box.append(title, list, msg, skip, hint);
  root.append(box);
  document.body.append(root);
  render();
}

document.addEventListener('fullscreenchange', () => { if (document.fullscreenElement) close(); });
