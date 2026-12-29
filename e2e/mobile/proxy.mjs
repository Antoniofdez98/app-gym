/**
 * Está entre la app del móvil simulado y el servidor de prueba:
 *
 *   node e2e/mobile/proxy.mjs <puerto> <dirección del servidor>
 *
 * `/retraso/3000` hace que todo tarde tres segundos más, para ver cómo va con mala conexión; `/retraso/0` lo quita.
 * `/espera/3000` contesta a los tres segundos: así espera un recorrido que no tiene nada que mirar en la pantalla.
 */
import { createServer, request as http } from 'node:http';
import { request as https } from 'node:https';
import { setTimeout as wait } from 'node:timers/promises';

const [port, target] = process.argv.slice(2);
const server = new URL(target);
const send = server.protocol === 'https:' ? https : http;
let delay = 0;

createServer(async (request, response) => {
  const asked = request.url.match(/^\/retraso\/(\d+)$/);
  if (asked) {
    delay = Number(asked[1]);
    response.end(String(delay));
    return;
  }
  const paused = request.url.match(/^\/espera\/(\d+)$/);
  if (paused) {
    await wait(Number(paused[1]));
    response.end();
    return;
  }
  if (delay) await wait(delay);
  const forward = send(new URL(request.url, server), {
    method: request.method, headers: { ...request.headers, host: server.host },
  }, (answer) => {
    response.writeHead(answer.statusCode, answer.headers);
    answer.pipe(response);
  });
  forward.on('error', (error) => {
    console.error(request.method, request.url.split('?')[0], error.message);
    if (response.headersSent) response.destroy();
    else response.writeHead(502).end();
  });
  request.pipe(forward);
}).listen(Number(port), () => console.log(`${port} → ${server.host}`));
