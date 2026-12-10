import { describe, expect, it } from 'vitest';
import { SimEngine } from './engine';
import { LocalSimSource, type Scheduler } from './LocalSimSource';
import type { SimEvent } from './types';

/** Scheduler palsu: frame hanya berjalan saat flush(nowMs) dipanggil. */
class FakeScheduler implements Scheduler {
  private cbs = new Map<number, (nowMs: number) => void>();
  private next = 1;
  request(cb: (nowMs: number) => void): number {
    const id = this.next++;
    this.cbs.set(id, cb);
    return id;
  }
  cancel(id: number): void {
    this.cbs.delete(id);
  }
  flush(nowMs: number): void {
    const due = [...this.cbs.values()];
    this.cbs.clear();
    for (const cb of due) cb(nowMs);
  }
  get pending(): number {
    return this.cbs.size;
  }
}

function setup() {
  const engine = new SimEngine({ rng: () => 0.5 });
  const sched = new FakeScheduler();
  const source = new LocalSimSource(engine, sched);
  const got: SimEvent[] = [];
  const unsubscribe = source.subscribe((e) => got.push(e));
  return { engine, sched, source, got, unsubscribe };
}

describe('LocalSimSource', () => {
  it('meneruskan event engine tiap frame setelah start()', () => {
    const { engine, sched, source, got } = setup();
    source.start();
    sched.flush(1000);
    sched.flush(1200);
    expect(engine.clock.minute).toBeGreaterThan(480);
    expect(got.some((e) => e.type === 'agent_state_changed')).toBe(true);
  });

  it('memakai selisih nowMs sebagai dt', () => {
    const { engine, sched, source } = setup();
    source.start();
    sched.flush(5000);                  // frame pertama: dt 0
    expect(engine.clock.minute).toBe(480);
    sched.flush(5100);                  // dt 0.1 detik
    expect(engine.clock.minute).toBeCloseTo(480 + 0.1 * 0.9);
  });

  it('start() dua kali tidak menggandakan frame', () => {
    const { sched, source } = setup();
    source.start();
    source.start();
    expect(sched.pending).toBe(1);
  });

  it('unsubscribe menghentikan pengiriman', () => {
    const { sched, source, got, unsubscribe } = setup();
    source.start();
    sched.flush(0);
    unsubscribe();
    const n = got.length;
    sched.flush(250);
    sched.flush(500);
    expect(got.length).toBe(n);
  });

  it('setPaused(true) membekukan jam', () => {
    const { engine, sched, source } = setup();
    source.start();
    sched.flush(0);
    source.setPaused(true);
    expect(source.paused).toBe(true);
    const before = engine.clock.minute;
    sched.flush(200);
    sched.flush(400);
    expect(engine.clock.minute).toBe(before);
    source.setPaused(false);
    expect(source.paused).toBe(false);
    sched.flush(600);
    expect(engine.clock.minute).toBeGreaterThan(before);
  });

  it('jumpTo, acceptOrder, dan restart meneruskan event ke pelanggan', () => {
    const { source, got } = setup();
    source.jumpTo(600);
    expect(got).toContainEqual({ type: 'clock_tick', minute: 600, phase: 'work' });
    expect(source.canAcceptOrder()).toEqual({ ok: true });
    source.acceptOrder('design');
    expect(got.some((e) => e.type === 'order_started' && e.order === 'design')).toBe(true);
    expect(source.canAcceptOrder()).toEqual({ ok: false, reason: 'Pesanan lain sedang berjalan' });
    source.restart();
    expect(got).toContainEqual({ type: 'order_finished', order: 'design', cancelled: true });
    expect(got[got.length - 1]).toEqual({ type: 'clock_tick', minute: 480, phase: 'arrival' });
  });

  it('stop() membatalkan frame berikutnya', () => {
    const { engine, sched, source } = setup();
    source.start();
    sched.flush(0);
    source.stop();
    expect(sched.pending).toBe(0);
    const before = engine.clock.minute;
    sched.flush(1000);
    expect(engine.clock.minute).toBe(before);
  });

  it('setelah stop lalu start, frame pertama tidak membawa selisih waktu lama', () => {
    const { engine, sched, source } = setup();
    source.start();
    sched.flush(0);
    source.stop();
    source.start();
    sched.flush(60000);
    expect(engine.clock.minute).toBe(480);
  });
});
