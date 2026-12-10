import { SimEngine } from './engine';
import type { AcceptCheck, EventSource, OrderId, SimEvent } from './types';

/** Penjadwal frame. Bawaan: requestAnimationFrame milik peramban. */
export interface Scheduler { request(cb: (nowMs: number) => void): number; cancel(id: number): void }

/** requestAnimationFrame diambil saat dipakai saja, agar modul ini tetap bisa diuji di node. */
const animationFrameScheduler: Scheduler = {
  request: (cb) => (globalThis as unknown as { requestAnimationFrame(cb: (t: number) => void): number }).requestAnimationFrame(cb),
  cancel: (id) => (globalThis as unknown as { cancelAnimationFrame(id: number): void }).cancelAnimationFrame(id),
};

/** Sumber event v1: menjalankan SimEngine di peramban, satu langkah per frame. */
export class LocalSimSource implements EventSource {
  private readonly listeners = new Set<(e: SimEvent) => void>();
  private frameId: number | null = null;
  private lastMs: number | null = null;

  constructor(
    private readonly engine: SimEngine = new SimEngine(),
    private readonly scheduler: Scheduler = animationFrameScheduler,
  ) {}

  get paused(): boolean {
    return this.engine.clock.paused;
  }

  subscribe(fn: (e: SimEvent) => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  start(): void {
    if (this.frameId !== null) return;
    this.lastMs = null;
    this.frameId = this.scheduler.request(this.frame);
  }

  stop(): void {
    if (this.frameId !== null) this.scheduler.cancel(this.frameId);
    this.frameId = null;
    this.lastMs = null;
  }

  setPaused(p: boolean): void {
    this.engine.setPaused(p);
  }

  jumpTo(minute: number): void {
    this.emit(this.engine.jumpTo(minute));
  }

  restart(): void {
    this.emit(this.engine.restart());
  }

  acceptOrder(id: OrderId): void {
    this.emit(this.engine.acceptOrder(id));
  }

  canAcceptOrder(): AcceptCheck {
    return this.engine.canAcceptOrder();
  }

  private readonly frame = (nowMs: number): void => {
    const dt = this.lastMs === null ? 0 : (nowMs - this.lastMs) / 1000;  // dt besar dipotong engine (MAX_DT)
    this.lastMs = nowMs;
    this.frameId = this.scheduler.request(this.frame);
    this.emit(this.engine.advance(dt));
  };

  private emit(events: SimEvent[]): void {
    const fns = [...this.listeners];
    for (const e of events) for (const fn of fns) fn(e);
  }
}
