import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { WebSocket, WebSocketServer } from 'ws';
import type { Office } from './office';
import { parseCmd, type AiInfo, type ServerMsg } from './protocol';

const HOST = '127.0.0.1';
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

/** Server HTTP + WebSocket (/ws) yang hanya mendengar 127.0.0.1. */
export async function startServer(
  office: Office,
  opts: { port: number; ai: () => AiInfo; results?: (id: string) => string | null },
): Promise<{ port: number; close(): Promise<void> }> {
  const http = createServer((req, res) => {
    const m = req.method === 'GET' ? /^\/api\/results\/([^/?]+)$/.exec((req.url ?? '').split('?')[0]) : null;
    if (m) {
      const text = opts.results?.(m[1]) ?? null;
      res.writeHead(text === null ? 404 : 200, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' });
      res.end(text ?? 'Hasil tidak ditemukan');
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Tidak ditemukan');
  });
  const wss = new WebSocketServer({ noServer: true });
  let lastStatus = '';

  const send = (ws: WebSocket, msg: ServerMsg) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg)); };
  const broadcast = (msg: ServerMsg) => { for (const ws of wss.clients) send(ws, msg); };
  const checkStatus = () => {
    const s = JSON.stringify(office.status(opts.ai()));
    if (s === lastStatus) return;
    lastStatus = s;
    for (const ws of wss.clients) if (ws.readyState === WebSocket.OPEN) ws.send(s);
  };

  const off = office.subscribe((events) => {
    broadcast({ kind: 'events', events });
    checkStatus();
  });

  http.on('upgrade', (req, socket, head) => {
    const origin = req.headers.origin;
    const path = (req.url ?? '').split('?')[0];
    if (path !== '/ws' || (origin !== undefined && !LOCAL_ORIGIN.test(origin))) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      send(ws, { kind: 'events', events: office.snapshot() });
      send(ws, office.status(opts.ai()));
      ws.on('message', (data) => {
        const cmd = parseCmd(String(data));
        if (!cmd) return;
        office.command(cmd);
        checkStatus();
      });
    });
  });

  await new Promise<void>((resolve) => http.listen(opts.port, HOST, resolve));
  const port = (http.address() as AddressInfo).port;
  return {
    port,
    close: async () => {
      off();
      for (const ws of wss.clients) ws.terminate();
      wss.close();
      await new Promise<void>((resolve) => http.close(() => resolve()));
    },
  };
}
