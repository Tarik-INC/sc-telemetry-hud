// CLI da ponte: `npm start`, `npm run mock`, `npm run dev`, `npm run dev:watch`. O app desktop usa electron/main.js.
import { startServer } from './bridge.js';

const flag = (f) => process.argv.includes(f);

try {
  const srv = await startServer({ dev: flag('--dev') ? true : undefined, mock: flag('--mock'), live: flag('--live') });
  process.on('SIGINT', () => { srv.close().finally(() => process.exit(0)); });
} catch (e) {
  console.error(e.code === 'EADDRINUSE' ? `Porta ocupada (${e.port ?? ''}). Feche a outra instância do MFD ou mude listen.port.` : e);
  process.exit(1);
}
