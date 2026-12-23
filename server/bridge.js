// Ponte: Game Telemetry (gRPC) -> navegador (WebSocket) + servidor das páginas do MFD.
// startServer() é usada pelo CLI (server/index.js) e pelo app desktop (electron/main.js).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { TelemetryClient } from './telemetry.js';
import { MockTelemetry } from './mock.js';
import { handleRadio } from './radio.js';
import { createMedia, handleMedia } from './media.js';
import { allowedRequest } from './origin.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')) : {}); // tolera BOM do Bloco de Notas
const truthy = (v) => /^(1|true|yes|on)$/i.test(v ?? '');

/** config.json (versionado, junto do app) + config.local.json (do usuário, com a passphrase) em configDir. */
export function loadConfig(configDir = root) {
  return { ...readJson(path.join(root, 'config.json')), ...readJson(path.join(configDir, 'config.local.json')) };
}

/** Mescla `patch` em configDir/config.local.json (o app empacotado não pode gravar dentro do asar). */
export function saveLocalConfig(configDir, patch) {
  const file = path.join(configDir, 'config.local.json');
  const next = { ...readJson(file), ...patch };
  fs.mkdirSync(configDir, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(next, null, 2));
  return next;
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const webRoot = path.join(root, 'web');
const iconRoot = path.join(root, 'node_modules', 'heroicons', '24'); // servido em /icons/<solid|outline>/<nome>.svg

/**
 * Sobe a ponte. Opções:
 *  - configDir: onde fica o config.local.json (padrão: raiz do projeto)
 *  - dev / mock: telemetria simulada (DEV_MODE=1 e --dev/--mock têm o mesmo efeito)
 *  - fallbackPort: se a porta estiver ocupada, usa uma livre em vez de falhar (app desktop)
 *  - live: recarrega a página quando web/ ou o config mudam (npm run dev:watch)
 * Devolve { host, port, mock, dev, close() }.
 */
export async function startServer({ configDir = root, dev, mock: mockOpt, fallbackPort = false, live = false } = {}) {
  let config = loadConfig(configDir);
  const passphrase = process.env.SC_TELEMETRY_PASSPHRASE ?? config.passphrase ?? '';
  // DEV_MODE=1: abre o MFD com dados simulados, sem o jogo e sem passphrase, só para testes.
  dev = dev ?? truthy(process.env.DEV_MODE);
  const mock = dev || mockOpt === true || config.mock === true;
  const httpHost = config.listen?.host ?? '127.0.0.1';
  const wantedPort = Number(process.env.PORT ?? config.listen?.port ?? 8742);

  const source = mock
    ? new MockTelemetry()
    : new TelemetryClient({ host: config.game?.host ?? '127.0.0.1', port: config.game?.port ?? 2942, passphrase });

  // ---------- HTTP estático ----------
  const media = createMedia();
  const server = http.createServer(async (req, res) => {
    if (!allowedRequest(req)) {
      res.writeHead(403, { 'content-type': MIME['.html'] }).end('Acesso recusado. Abra o MFD por localhost ou pelo IP deste computador.');
      return;
    }
    const url = new URL(req.url, 'http://x');
    if (await handleRadio(req, res, url)) return;
    if (await handleMedia(media, req, res, url)) return;
    let p;
    try { p = decodeURIComponent(url.pathname); } catch { res.writeHead(400).end(); return; }
    if (p === '/') p = '/index.html';
    const icon = /^\/icons\/(solid|outline)\/([a-z0-9-]+)\.svg$/.exec(p);
    const file = icon ? path.join(iconRoot, icon[1], `${icon[2]}.svg`) : path.normalize(path.join(webRoot, p));
    if (!icon && !file.startsWith(webRoot + path.sep)) { res.writeHead(403).end(); return; }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404).end('not found'); return; }
      // Os ícones não mudam: com cache, trocar tocar/parar não pisca.
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream', 'cache-control': icon ? 'max-age=86400' : 'no-store' });
      res.end(data);
    });
  });

  // ---------- WebSocket ----------
  const wss = new WebSocketServer({ server, path: '/ws', verifyClient: ({ req }, done) => done(allowedRequest(req), 403) });
  wss.on('error', () => {}); // o ws repassa os erros do servidor HTTP (ex.: porta ocupada); listen() já os trata
  let lastStatus = { state: 'connecting', detail: '' };
  let lastActions = [];
  const contractCache = { revision: -1, details: null };

  const boot = live ? Date.now() : 0; // muda a cada reinício: a página que reconectar sabe que precisa recarregar
  const clientConfig = () => ({ live: boot, themeFallback: config.themeFallback, pages: config.pages, actions: config.actions ?? {}, ships: config.ships ?? [], custom: config.custom ?? [], mock, dev });
  const send = (ws, msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));
  const broadcast = (msg) => { const s = JSON.stringify(msg); for (const ws of wss.clients) if (ws.readyState === 1) ws.send(s); };

  source.on('status', (s) => { lastStatus = s; console.log(`[telemetria] ${s.state} ${s.detail ?? ''}`); broadcast({ type: 'status', ...s }); });
  source.on('actions', (a) => { lastActions = a; broadcast({ type: 'actions', actions: a }); });
  source.on('frame', (f) => {
    // A API manda os detalhes do contrato só uma vez por revisão: guardamos e reaplicamos em todo frame.
    const tc = f.actor?.state?.tracked_contract;
    if (tc) {
      if (tc.details) { contractCache.revision = tc.revision; contractCache.details = tc.details; }
      else if (tc.revision === contractCache.revision) tc.details = contractCache.details;
    }
    broadcast({ type: 'frame', frame: f });
  });

  const lastPress = new Map();
  wss.on('connection', (ws) => {
    send(ws, { type: 'config', config: clientConfig() });
    send(ws, { type: 'status', ...lastStatus });
    send(ws, { type: 'actions', actions: lastActions });
    ws.on('message', async (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      if (msg.type !== 'action' || typeof msg.name !== 'string') return;
      // Só dispara ações que o jogo listou, e no máximo uma a cada 250 ms por ação (o jogo limita em 200 ms).
      if (!mock && !lastActions.some((a) => a.action_name === msg.name)) {
        send(ws, { type: 'action_result', id: msg.id, name: msg.name, status: 'UNKNOWN_ACTION', message: 'ação não listada pelo jogo' });
        return;
      }
      const now = Date.now();
      if (now - (lastPress.get(msg.name) ?? 0) < 250) {
        send(ws, { type: 'action_result', id: msg.id, name: msg.name, status: 'RATE_LIMITED', message: '' });
        return;
      }
      lastPress.set(msg.name, now);
      const r = await source.trigger(msg.name, msg.holdMs);
      send(ws, { type: 'action_result', id: msg.id, name: msg.name, ...r });
    });
  });

  // ---------- dev:watch ----------
  // Recarrega a página quando web/ ou o config mudam. Mudança no código do servidor é com o `node --watch`, que
  // reinicia o processo inteiro.
  const watchers = [];
  let reloadTimer = null;
  if (live) {
    const changed = () => {
      clearTimeout(reloadTimer);
      reloadTimer = setTimeout(() => { // um salvar gera vários eventos: junta todos
        try { config = loadConfig(configDir); } catch (e) { console.warn(`[dev] config com erro, mantido o anterior: ${e.message}`); }
        console.log('[dev] arquivos mudaram: recarregando a página');
        broadcast({ type: 'reload' });
      }, 150);
    };
    // Pasta a pasta (sem `recursive`), para continuar valendo quando o editor salva trocando o arquivo.
    const sub = fs.readdirSync(webRoot, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => path.join(webRoot, d.name));
    for (const dir of [webRoot, ...sub]) {
      watchers.push(fs.watch(dir, (_e, f) => { if (f && !f.startsWith('.') && !f.endsWith('~')) changed(); })); // ignora temporários do editor
    }
    for (const dir of new Set([root, configDir])) {
      watchers.push(fs.watch(dir, (_e, f) => { if (/^config(\.local)?\.json$/.test(f ?? '')) changed(); }));
    }
  }

  // ---------- sobe ----------
  const listen = (port) => new Promise((resolve, reject) => {
    const onError = (e) => { server.off('listening', onListening); reject(e); };
    const onListening = () => { server.off('error', onError); resolve(server.address().port); };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, httpHost);
  });
  let port;
  try {
    port = await listen(wantedPort);
  } catch (e) {
    if (e.code !== 'EADDRINUSE' || !fallbackPort) throw e;
    console.warn(`Porta ${wantedPort} ocupada; usando uma livre.`);
    port = await listen(0);
  }

  console.log(`MFD em http://${httpHost === '0.0.0.0' ? 'localhost' : httpHost}:${port}  (${mock ? 'simulado' : 'jogo em ' + (config.game?.host ?? '127.0.0.1') + ':' + (config.game?.port ?? 2942)})`);
  if (httpHost !== '127.0.0.1' && httpHost !== 'localhost') {
    console.warn('AVISO: o MFD está aberto na rede. Qualquer aparelho nela pode ver sua telemetria e apertar os botões de ação.');
  }
  if (dev) console.log('[DEV_MODE] telemetria simulada: o jogo e a passphrase não são necessários (MOCK_SHIP=tour troca de nave a cada 8 s).');
  source.start();

  return {
    host: httpHost, port, mock, dev,
    close: () => new Promise((resolve) => {
      source.stop();
      media.close();
      clearTimeout(reloadTimer);
      for (const w of watchers) w.close();
      for (const ws of wss.clients) ws.terminate();
      wss.close();
      server.close(() => resolve());
      server.closeAllConnections?.();
    }),
  };
}
