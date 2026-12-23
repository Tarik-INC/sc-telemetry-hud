// Modo Spotify: controla o app do Spotify que roda NESTE PC pelos controles de mídia do sistema, o mesmo caminho das
// teclas multimídia. Não usa a API do Spotify (sem conta de desenvolvedor e sem login).
// Linux: MPRIS (D-Bus), via busctl. Windows: SMTC, via media-windows.ps1 (um PowerShell que fica aberto).
import { execFile, spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const COMMANDS = ['toggle', 'pause', 'next', 'prev'];
const OFF = { available: true, running: false, playing: false, title: '', artist: '', art: '' };

// ---------- Linux (MPRIS) ----------
function mpris() {
  const DEST = ['org.mpris.MediaPlayer2.spotify', '/org/mpris/MediaPlayer2', 'org.mpris.MediaPlayer2.Player'];
  const METHOD = { toggle: 'PlayPause', pause: 'Pause', next: 'Next', prev: 'Previous' };
  // --auto-start=no: perguntar pelo estado não pode abrir o Spotify.
  const busctl = (verb, ...args) => new Promise((resolve, reject) => {
    execFile('busctl', ['--user', '--auto-start=no', '--json=short', verb, ...DEST, ...args], { timeout: 5000 }, (e, out) => (e ? reject(e) : resolve(out)));
  });
  return {
    async state() {
      try {
        const [status, meta] = (await busctl('get-property', 'PlaybackStatus', 'Metadata')).trim().split('\n').map((l) => JSON.parse(l).data);
        const art = String(meta['mpris:artUrl']?.data ?? '');
        return {
          available: true, running: true, playing: status === 'Playing',
          title: String(meta['xesam:title']?.data ?? ''), artist: [meta['xesam:artist']?.data ?? []].flat().join(', '),
          art: art.startsWith('https://') ? art : '',
        };
      } catch (e) {
        return { ...OFF, available: e.code !== 'ENOENT' }; // ENOENT: sistema sem busctl
      }
    },
    command: (name) => busctl('call', METHOD[name]),
    art: async () => null, // a capa é um link https, a página carrega direto
    close() {},
  };
}

// ---------- Windows (SMTC) ----------
function smtc() {
  // No app empacotado o PowerShell não lê dentro do asar: o script fica em app.asar.unpacked (package.json → asarUnpack).
  const script = path.join(here, 'media-windows.ps1').replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`);
  const waiting = new Map();
  let child = null, buffer = '', seq = 0;
  let track = '', polls = 0;

  function open() {
    if (child) return child;
    const c = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    c.stdout.setEncoding('utf8');
    c.stdout.on('data', (data) => {
      buffer += data;
      let end;
      while ((end = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, end).trim();
        buffer = buffer.slice(end + 1);
        try { const reply = JSON.parse(line); waiting.get(reply.id)?.(reply); } catch { /* linha que não é resposta */ }
      }
    });
    const gone = () => {
      if (child !== c) return;
      child = null; buffer = '';
      for (const done of [...waiting.values()]) done({ ok: false });
    };
    c.on('exit', gone);
    c.on('error', gone);
    c.stdin.on('error', () => {});
    child = c;
    return c;
  }

  function ask(command) {
    const id = ++seq;
    return new Promise((resolve) => {
      const done = (reply) => { clearTimeout(timer); waiting.delete(id); resolve(reply); };
      const timer = setTimeout(() => { done({ ok: false }); child?.kill(); }, 10_000);
      const c = open();
      waiting.set(id, done);
      c.stdin.write(`${id} ${command}\n`);
    });
  }

  return {
    async state() {
      const r = await ask('state');
      // Com `error`, o PowerShell está de pé e foi só este pedido que falhou (ex.: no meio da troca de faixa).
      if (r.error) throw new Error(r.error);
      if (!r.ok) return { ...OFF, available: false };
      if (!r.running) return OFF;
      const key = `${r.artist}|${r.title}`;
      if (key === track) polls++; else { track = key; polls = 0; }
      // O Windows costuma atualizar a capa um pouco depois do título: a página a busca de novo (v=1) após duas leituras.
      const art = r.hasArt ? `/api/media/art?k=${encodeURIComponent(key)}&v=${polls < 2 ? 0 : 1}` : '';
      return { available: true, running: true, playing: !!r.playing, title: r.title ?? '', artist: r.artist ?? '', art };
    },
    async command(name) {
      const r = await ask(name);
      if (!r.ok || !r.running) throw new Error('Spotify indisponível');
    },
    async art() {
      const r = await ask('art');
      return r.art ? Buffer.from(r.art, 'base64') : null;
    },
    close() { child?.kill(); },
  };
}

export function createMedia(platform = process.platform) {
  if (platform === 'linux') return mpris();
  if (platform === 'win32') return smtc();
  return { state: async () => ({ ...OFF, available: false }), command: async () => { throw new Error('sistema sem suporte'); }, art: async () => null, close() {} };
}

// Um site qualquer aberto no navegador não pode mandar comandos: o navegador sempre informa a origem num POST.
function foreignOrigin(req) {
  const { origin, host } = req.headers;
  if (!origin) return false;
  try { return new URL(origin).host !== host; } catch { return true; }
}

/** Atende /api/media/*. Devolve true se tratou a requisição. */
export async function handleMedia(media, req, res, url) {
  if (!url.pathname.startsWith('/api/media/')) return false;
  const send = (code, body, type = 'application/json; charset=utf-8') => {
    res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' });
    res.end(Buffer.isBuffer(body) ? body : JSON.stringify(body));
  };
  const route = url.pathname.slice('/api/media/'.length);
  try {
    if (req.method === 'GET' && route === 'state') return send(200, await media.state()), true;
    if (req.method === 'GET' && route === 'art') {
      const image = await media.art();
      if (!image) return send(404, { error: 'sem capa' }), true;
      return send(200, image, image[0] === 0x89 ? 'image/png' : 'image/jpeg'), true;
    }
    if (req.method === 'POST' && COMMANDS.includes(route)) {
      if (foreignOrigin(req)) return send(403, { error: 'origem não permitida' }), true;
      await media.command(route);
      return send(200, { ok: true }), true;
    }
    send(404, { error: 'rota desconhecida' });
  } catch {
    send(502, { error: 'Spotify indisponível' });
  }
  return true;
}
