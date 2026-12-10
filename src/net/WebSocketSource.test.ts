import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ServerMsg } from '../../server/protocol';
import type { SimEvent } from '../sim/types';
import { WebSocketSource, type SocketLike, type SourceStatus } from './WebSocketSource';

class FakeSocket implements SocketLike {
  sent: string[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  send(s: string) { this.sent.push(s); }
  close() { this.closed = true; this.onclose?.(); }
  receive(m: ServerMsg) { this.onmessage?.({ data: JSON.stringify(m) }); }
}

let sockets: FakeSocket[];
const open = vi.fn((_url: string) => { const s = new FakeSocket(); sockets.push(s); return s; });

beforeEach(() => { sockets = []; open.mockClear(); vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

function started() {
  const src = new WebSocketSource('ws://localhost:5173/ws', open);
  src.start();
  sockets[0].onopen?.();
  return src;
}

const STATUS: ServerMsg = { kind: 'status', paused: true, canAccept: { ok: false, reason: 'Sedang istirahat' }, ai: { ready: false, reason: 'x' } };

describe('WebSocketSource', () => {
  it('start membuka url', () => {
    started();
    expect(open).toHaveBeenCalledWith('ws://localhost:5173/ws');
  });

  it('meneruskan event ke subscriber berurutan', () => {
    const src = started();
    const got: SimEvent[] = [];
    src.subscribe((e) => got.push(e));
    sockets[0].receive({ kind: 'events', events: [{ type: 'clock_tick', minute: 480, phase: 'arrival' }, { type: 'clock_tick', minute: 481, phase: 'arrival' }] });
    expect(got.map((e) => (e as { minute: number }).minute)).toEqual([480, 481]);
  });

  it('status mengubah paused dan canAcceptOrder serta memanggil onStatus', () => {
    const src = started();
    expect(src.canAcceptOrder()).toEqual({ ok: false, reason: 'Menyambung ke server…' });
    const seen: SourceStatus[] = [];
    src.onStatus((s) => seen.push(s));
    sockets[0].receive(STATUS);
    expect(src.paused).toBe(true);
    expect(src.canAcceptOrder()).toEqual({ ok: false, reason: 'Sedang istirahat' });
    expect(seen.at(-1)).toEqual({ connected: true, paused: true, canAccept: { ok: false, reason: 'Sedang istirahat' }, ai: { ready: false, reason: 'x' } });
  });

  it('perintah dikirim sebagai JSON', () => {
    const src = started();
    src.setPaused(true);
    src.jumpTo(720);
    src.restart();
    src.acceptOrder('apk');
    src.sendChat('halo');
    expect(sockets[0].sent.map((s) => JSON.parse(s))).toEqual([
      { cmd: 'pause', value: true }, { cmd: 'jump', minute: 720 }, { cmd: 'restart' },
      { cmd: 'order', id: 'apk' }, { cmd: 'chat', text: 'halo' },
    ]);
    expect(src.paused).toBe(true);
  });

  it('terputus: menyambung lagi setelah 2000 ms dan melapor connected false', () => {
    const src = started();
    const seen: SourceStatus[] = [];
    src.onStatus((s) => seen.push(s));
    sockets[0].onclose?.();
    expect(seen.at(-1)?.connected).toBe(false);
    vi.advanceTimersByTime(1999);
    expect(sockets).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(sockets).toHaveLength(2);
  });

  it('setelah stop tidak menyambung lagi', () => {
    const src = started();
    src.stop();
    expect(sockets[0].closed).toBe(true);
    vi.advanceTimersByTime(10000);
    expect(sockets).toHaveLength(1);
  });
});
