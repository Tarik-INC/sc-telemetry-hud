// Cliente gRPC da Game Telemetry API (Star Citizen Alpha 5.0).
// Docs: https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/telemetry/
import { EventEmitter } from 'node:events';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import grpc from '@grpc/grpc-js';
import protoLoader from '@grpc/proto-loader';

const here = path.dirname(fileURLToPath(import.meta.url));
const PROTO_ROOT = path.join(here, '..', 'proto');

function loadService() {
  const def = protoLoader.loadSync('sc/game/telemetry/v1/api.proto', {
    includeDirs: [PROTO_ROOT],
    keepCase: true, // nomes de campo iguais ao .proto (snake_case)
    longs: Number,
    enums: String,
    defaults: false, // campos ausentes ficam undefined: o front trata com ??
    oneofs: false,
  });
  const pkg = grpc.loadPackageDefinition(def);
  return pkg.sc.game.telemetry.v1.GameTelemetryService;
}

/**
 * Emite:
 *  - 'status' { state: 'connecting'|'connected'|'disconnected'|'auth_error', detail }
 *  - 'frame'  TelemetryStreamResponse
 *  - 'actions' TriggerableAction[]
 */
export class TelemetryClient extends EventEmitter {
  constructor({ host = '127.0.0.1', port = 2942, passphrase = '' }) {
    super();
    this.addr = `${host}:${port}`;
    this.passphrase = passphrase;
    this.Service = loadService();
    this.client = new this.Service(this.addr, grpc.credentials.createInsecure());
    this.stream = null;
    this.retryMs = 1000;
    this.stopped = false;
    this.lastFrameAt = 0;
    this.actions = [];
  }

  meta() {
    const md = new grpc.Metadata();
    md.set('authorization', `Bearer ${this.passphrase}`); // "Bearer " é case-sensitive
    return md;
  }

  start() {
    this.stopped = false;
    this.#open();
    // Watchdog: header.sequence parou de chegar => reabre o stream.
    this.watchdog = setInterval(() => {
      if (this.stream && this.lastFrameAt && Date.now() - this.lastFrameAt > 5000) {
        this.emit('status', { state: 'disconnected', detail: 'stream congelado, reconectando' });
        this.stream.cancel();
      }
    }, 2000);
  }

  stop() {
    this.stopped = true;
    clearInterval(this.watchdog);
    this.stream?.cancel();
    this.client.close();
  }

  #open() {
    if (this.stopped) return;
    if (!this.passphrase) {
      this.emit('status', { state: 'auth_error', reason: 'missing', detail: 'Passphrase não configurada' });
      return;
    }
    this.emit('status', { state: 'connecting', detail: this.addr });
    this.lastFrameAt = 0;
    let gotFrame = false;
    const s = this.client.TelemetryStream({}, this.meta());
    this.stream = s;

    s.on('data', (frame) => {
      if (!gotFrame) {
        gotFrame = true;
        this.retryMs = 1000;
        this.emit('status', { state: 'connected', detail: this.addr });
        this.refreshActions();
      }
      this.lastFrameAt = Date.now();
      this.emit('frame', frame);
    });

    s.on('error', (err) => {
      if (this.stream !== s) return;
      this.stream = null;
      if (err.code === grpc.status.UNAUTHENTICATED) {
        // Passphrase errada ou regenerada no jogo: tentar de novo com a mesma não adianta.
        this.emit('status', { state: 'auth_error', reason: 'rejected', detail: 'Passphrase recusada. Copie de novo do jogo.' });
        return;
      }
      const why =
        err.code === grpc.status.UNAVAILABLE ? 'jogo fechado ou telemetria desligada' :
        err.code === grpc.status.RESOURCE_EXHAUSTED ? 'muitas tentativas, aguardando' :
        err.code === grpc.status.CANCELLED ? 'reconectando' : err.details || err.message;
      this.emit('status', { state: 'disconnected', detail: why });
      this.#retry();
    });

    s.on('end', () => {
      if (this.stream !== s) return;
      this.stream = null;
      this.emit('status', { state: 'disconnected', detail: 'stream encerrado' });
      this.#retry();
    });
  }

  #retry() {
    if (this.stopped) return;
    setTimeout(() => this.#open(), this.retryMs);
    this.retryMs = Math.min(this.retryMs * 2, 10000);
  }

  refreshActions() {
    this.client.ListTriggerableActions({}, this.meta(), (err, res) => {
      if (err) return; // ações podem estar desligadas no jogo; não é fatal
      this.actions = res.actions ?? [];
      this.emit('actions', this.actions);
    });
  }

  trigger(actionName, holdMs) {
    return new Promise((resolve) => {
      const req = { action_name: actionName };
      if (holdMs) req.hold_ms = Math.min(Math.max(0, holdMs | 0), 10000);
      this.client.TriggerGameAction(req, this.meta(), (err, res) => {
        if (err) resolve({ status: 'ERROR', message: err.details || err.message });
        else resolve({ status: (res.status || '').replace('TRIGGER_GAME_ACTION_STATUS_', ''), message: res.message });
      });
    });
  }
}
