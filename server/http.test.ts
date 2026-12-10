import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { startServer } from './http';
import { Office } from './office';
import type { ServerMsg } from './protocol';

let close: (() => Promise<void>) | null = null;
afterEach(async () => { await close?.(); close = null; });

async function boot() {
  const office = new Office();
  const srv = await startServer(office, { port: 0, ai: () => ({ ready: false, reason: 'Kunci API belum diisi di server/.env' }) });
  close = srv.close;
  return { office, url: `ws://127.0.0.1:${srv.port}/ws` };
}

function connect(url: string, origin = 'http://localhost:5173') {
  const ws = new WebSocket(url, { origin });
  const msgs: ServerMsg[] = [];
  ws.on('message', (d) => msgs.push(JSON.parse(String(d)) as ServerMsg));
  const until = async (pred: () => boolean, ms = 2000) => {
    const end = Date.now() + ms;
    while (!pred()) {
      if (Date.now() > end) throw new Error('waktu habis');
      await new Promise((r) => setTimeout(r, 10));
    }
  };
  return { ws, msgs, until };
}

describe('startServer', () => {
  it('mengirim snapshot lalu status, dan menjalankan perintah', async () => {
    const { url } = await boot();
    const c = connect(url);
    await c.until(() => c.msgs.length >= 2);
    expect(c.msgs[0].kind).toBe('events');
    expect((c.msgs[0] as Extract<ServerMsg, { kind: 'events' }>).events[0].type).toBe('clock_tick');
    expect(c.msgs[1]).toMatchObject({ kind: 'status', paused: false, ai: { ready: false } });
    c.ws.send('{"cmd":"jump","minute":900}');
    await c.until(() => c.msgs.some((m) => m.kind === 'events' && m.events.some((e) => e.type === 'clock_tick' && e.minute === 900)));
    c.ws.close();
  });

  it('mengabaikan pesan rusak tanpa memutus koneksi', async () => {
    const { url } = await boot();
    const c = connect(url);
    await c.until(() => c.msgs.length >= 2);
    c.ws.send('bukan json');
    c.ws.send('{"cmd":"jump","minute":720}');
    await c.until(() => c.msgs.some((m) => m.kind === 'events' && m.events.some((e) => e.type === 'clock_tick' && e.minute === 720)));
    c.ws.close();
  });

  it('menolak Origin dari luar localhost', async () => {
    const { url } = await boot();
    const c = connect(url, 'http://evil.example');
    const result = await new Promise<string>((resolve) => {
      c.ws.on('open', () => resolve('terbuka'));
      c.ws.on('error', () => resolve('ditolak'));
      c.ws.on('close', () => resolve('ditolak'));
    });
    expect(result).toBe('ditolak');
    expect(c.msgs).toEqual([]);
  });
});
