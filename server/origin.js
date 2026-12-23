// Quem pode falar com a ponte. Qualquer site aberto no navegador alcança 127.0.0.1 (e o WebSocket não passa por CORS),
// então todo pedido é conferido:
//  - Host: só IP, localhost, nome sem ponto (o do PC) ou *.local. Um domínio da internet aqui é "DNS rebinding": o
//    site aponta o próprio domínio para 127.0.0.1 e passa a parecer da mesma origem.
//  - Origin: quando o navegador a envia (WebSocket, POST), tem que ser a própria ponte.
import net from 'node:net';
import os from 'node:os';

const parse = (url) => { try { return new URL(url); } catch { return null; } };

function localName(hostname) {
  const name = hostname.replace(/^\[|\]$/g, ''); // IPv6 vem entre colchetes
  return net.isIP(name) !== 0 || !name.includes('.') || name.endsWith('.local') || name === os.hostname().toLowerCase();
}

export function allowedRequest({ headers }) {
  const host = parse(`http://${headers.host ?? ''}`);
  if (!host || !localName(host.hostname)) return false;
  return headers.origin === undefined || parse(headers.origin)?.host === host.host;
}
