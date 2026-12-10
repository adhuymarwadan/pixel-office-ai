import type { AiInfo, ClientCmd, ServerMsg } from '../../server/protocol';
import type { AcceptCheck, EventSource, OrderId, SimEvent } from '../sim/types';

/** Bagian WebSocket yang dipakai; bisa diganti tiruan saat tes. */
export interface SocketLike {
  send(s: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
}

export interface SourceStatus { connected: boolean; paused: boolean; canAccept: AcceptCheck; ai: AiInfo }

const RETRY_MS = 2000;

/** Sumber event Tahap AI: kantor berjalan di server, browser hanya menerima event dan mengirim perintah. */
export class WebSocketSource implements EventSource {
  private readonly listeners = new Set<(e: SimEvent) => void>();
  private readonly statusListeners = new Set<(s: SourceStatus) => void>();
  private socket: SocketLike | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private running = false;
  private status: SourceStatus = {
    connected: false, paused: false,
    canAccept: { ok: false, reason: 'Menyambung ke server…' },
    ai: { ready: false, reason: 'Menyambung ke server…' },
  };

  constructor(
    private readonly url: string,
    private readonly open: (url: string) => SocketLike = (u) => new WebSocket(u) as unknown as SocketLike,
  ) {}

  get paused(): boolean {
    return this.status.paused;
  }

  subscribe(fn: (e: SimEvent) => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  onStatus(fn: (s: SourceStatus) => void): () => void {
    this.statusListeners.add(fn);
    return () => { this.statusListeners.delete(fn); };
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.connect();
  }

  stop(): void {
    this.running = false;
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    const s = this.socket;
    this.socket = null;
    s?.close();
  }

  setPaused(p: boolean): void {
    this.send({ cmd: 'pause', value: p });
    this.update({ paused: p });
  }

  jumpTo(minute: number): void { this.send({ cmd: 'jump', minute }); }
  restart(): void { this.send({ cmd: 'restart' }); }
  acceptOrder(id: OrderId): void { this.send({ cmd: 'order', id }); }
  sendChat(text: string): void { this.send({ cmd: 'chat', text }); }

  canAcceptOrder(): AcceptCheck {
    return this.status.canAccept;
  }

  private connect(): void {
    const s = this.open(this.url);
    this.socket = s;
    s.onopen = () => { if (this.socket === s) this.update({ connected: true }); };
    s.onmessage = (e) => { if (this.socket === s) this.receive(String(e.data)); };
    s.onclose = () => {
      if (this.socket !== s) return;
      this.socket = null;
      this.update({ connected: false, canAccept: { ok: false, reason: 'Terputus dari server' } });
      if (this.running) this.retry = setTimeout(() => { this.retry = null; if (this.running) this.connect(); }, RETRY_MS);
    };
  }

  private receive(raw: string): void {
    let msg: ServerMsg;
    try { msg = JSON.parse(raw) as ServerMsg; } catch { return; }
    if (msg.kind === 'events') {
      const fns = [...this.listeners];
      for (const e of msg.events) for (const fn of fns) fn(e);
    } else if (msg.kind === 'status') {
      this.update({ paused: msg.paused, canAccept: msg.canAccept, ai: msg.ai });
    }
  }

  private send(c: ClientCmd): void {
    this.socket?.send(JSON.stringify(c));
  }

  private update(patch: Partial<SourceStatus>): void {
    this.status = { ...this.status, ...patch };
    for (const fn of [...this.statusListeners]) fn(this.status);
  }
}
