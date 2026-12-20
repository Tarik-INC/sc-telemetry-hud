// App desktop: sobe a ponte (server/bridge.js) dentro do Electron e mostra o MFD numa janela,
// no monitor escolhido. A passphrase fica em userData/config.local.json (nunca vai para o navegador).
import { app, BrowserWindow, Menu, ipcMain, screen } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer, loadConfig, saveLocalConfig } from '../server/bridge.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const dev = process.argv.includes('--dev') || /^(1|true|yes|on)$/i.test(process.env.DEV_MODE ?? '');

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

const configDir = () => app.getPath('userData');
const stateFile = () => path.join(configDir(), 'window-state.json');

// ---------- estado da janela (monitor e tela cheia) ----------
const displayKey = (d) => `${d.bounds.x},${d.bounds.y},${d.bounds.width}x${d.bounds.height}`;
function readState() { try { return JSON.parse(fs.readFileSync(stateFile(), 'utf8')); } catch { return {}; } }
function writeState(patch) {
  try {
    fs.mkdirSync(configDir(), { recursive: true });
    fs.writeFileSync(stateFile(), JSON.stringify({ ...readState(), ...patch }));
  } catch { /* só perde a preferência */ }
}

/** Monitor salvo; senão o primeiro que não é o principal (o monitor extra); senão o principal. */
function pickDisplay() {
  const all = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  const saved = readState().display;
  return all.find((d) => displayKey(d) === saved) ?? all.find((d) => d.id !== primary.id) ?? primary;
}

let win = null;
let srv = null;
let origin = '';

function placeOn(display, fullscreen) {
  if (!win) return;
  win.setFullScreen(false);
  const b = display.workArea;
  const w = Math.min(1280, b.width), h = Math.min(720, b.height);
  win.setBounds({ x: b.x + Math.round((b.width - w) / 2), y: b.y + Math.round((b.height - h) / 2), width: w, height: h });
  if (fullscreen) win.setFullScreen(true);
  writeState({ display: displayKey(display), fullscreen });
}

function createWindow() {
  const display = pickDisplay();
  const multi = screen.getAllDisplays().length > 1;
  const fullscreen = readState().fullscreen ?? multi; // com um monitor só, abre em janela para não cobrir a tela de trabalho
  win = new BrowserWindow({
    width: 1280, height: 720, show: false, backgroundColor: '#070b14', title: 'SC MFD',
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(here, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.removeMenu();
  placeOn(display, fullscreen);
  win.once('ready-to-show', () => win.show());
  win.on('leave-full-screen', () => writeState({ fullscreen: false }));
  win.on('enter-full-screen', () => writeState({ fullscreen: true }));
  win.on('closed', () => { win = null; });

  // Só o próprio MFD: nada de abrir ou navegar para fora do servidor local.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(origin)) e.preventDefault(); });
  if (!app.isPackaged) win.webContents.on('before-input-event', (_e, i) => { if (i.type === 'keyDown' && i.key === 'F12') win.webContents.toggleDevTools(); });
  load();
}

const load = () => win?.loadURL(`${origin}/?picker=0`);

async function boot() {
  srv = await startServer({ configDir: configDir(), dev, fallbackPort: true });
  origin = `http://127.0.0.1:${srv.port}`;
}

// ---------- IPC (só aceita chamadas da nossa janela) ----------
const fromMfd = (e) => !!win && e.sender === win.webContents && String(e.senderFrame?.url ?? '').startsWith(origin);
const handle = (name, fn) => ipcMain.handle(name, (e, ...a) => { if (!fromMfd(e)) throw new Error('origem não permitida'); return fn(...a); });

handle('mfd:list-displays', () => {
  const primary = screen.getPrimaryDisplay();
  const here_ = screen.getDisplayMatching(win.getBounds());
  const saved = readState().display;
  return screen.getAllDisplays()
    .sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y)
    .map((d) => ({ id: displayKey(d), label: d.label || '', width: d.bounds.width, height: d.bounds.height, primary: d.id === primary.id, current: d.id === here_.id, saved: displayKey(d) === saved }));
});

handle('mfd:move-to-display', (id) => {
  const d = screen.getAllDisplays().find((x) => displayKey(x) === id);
  if (!d) return false;
  placeOn(d, true);
  return true;
});

handle('mfd:get-settings', () => {
  const c = loadConfig(configDir());
  return { dev, hasPassphrase: !!(process.env.SC_TELEMETRY_PASSPHRASE || c.passphrase), gameHost: c.game?.host ?? '127.0.0.1', gamePort: c.game?.port ?? 2942 };
});

handle('mfd:save-settings', async (s) => {
  const patch = {};
  if (typeof s?.passphrase === 'string' && s.passphrase.trim()) patch.passphrase = s.passphrase.trim();
  const host = typeof s?.gameHost === 'string' ? s.gameHost.trim() : '';
  const port = Number(s?.gamePort);
  if (host || s?.gamePort !== undefined) {
    if (host && !/^[A-Za-z0-9.\-:]+$/.test(host)) throw new Error('Endereço do jogo inválido');
    if (s?.gamePort !== undefined && !(Number.isInteger(port) && port > 0 && port < 65536)) throw new Error('Porta do jogo inválida');
    const cur = loadConfig(configDir()).game ?? {};
    patch.game = { ...cur, ...(host ? { host } : {}), ...(s?.gamePort !== undefined ? { port } : {}) };
  }
  saveLocalConfig(configDir(), patch);
  // Reinicia a ponte para aplicar a passphrase/endereço novos e recarrega a janela.
  await srv.close();
  await boot();
  load();
  return true;
});

// ---------- ciclo de vida ----------
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => { srv?.close(); });

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  try {
    await boot();
  } catch (e) {
    console.error(e);
    app.quit();
    return;
  }
  createWindow();
});
