import { describe, expect, it } from 'vitest';
import { SimEngine } from './engine';
import { ORDERS } from './orders';
import type { OrderId, SimEvent } from './types';

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const IDS: OrderId[] = ['website', 'apk', 'design'];
type OrderEvent = Extract<SimEvent, { type: 'order_started' | 'order_step_changed' | 'order_finished' }>;
interface Logged { minute: number; e: OrderEvent }

const isOrderEvent = (e: SimEvent): e is OrderEvent =>
  e.type === 'order_started' || e.type === 'order_step_changed' || e.type === 'order_finished';

/** Mulai pesanan di menit tertentu lalu jalankan sampai selesai (atau batas langkah). */
function runOrder(id: OrderId, start: number) {
  const engine = new SimEngine({ rng: mulberry32(3) });
  engine.jumpTo(start);
  const log: Logged[] = [];
  const push = (out: SimEvent[]) => { for (const e of out) if (isOrderEvent(e)) log.push({ minute: engine.clock.minute, e }); };
  push(engine.acceptOrder(id));
  for (let i = 0; i < 20000 && !log.some((l) => l.e.type === 'order_finished'); i++) push(engine.advance(0.1));
  return { engine, log };
}

describe('ORDERS', () => {
  const work = (id: OrderId) => ORDERS[id].steps.slice(2, -2).map((s) => s.agents);

  it('punya judul sesuai spec', () => {
    expect(ORDERS.website.title).toBe('Website sistem');
    expect(ORDERS.apk.title).toBe('Aplikasi Android (APK)');
    expect(ORDERS.design.title).toBe('Desain (logo dan poster)');
  });

  it('urutan langkah kerja sesuai tabel spec 5', () => {
    expect(work('website')).toEqual([['michael'], ['sarah'], ['alex', 'rina'], ['raka'], ['david']]);
    expect(work('apk')).toEqual([['michael'], ['sarah'], ['bima', 'rina'], ['raka'], ['david']]);
    expect(work('design')).toEqual([['michael'], ['sarah', 'laras'], ['david']]);
  });

  it('langkah pertama, kedua, dan terakhir melibatkan orang yang benar', () => {
    for (const id of IDS) {
      const s = ORDERS[id].steps;
      expect(s[0].agents).toEqual(expect.arrayContaining(['customer', 'ceo']));
      expect(s[1].agents).toContain('maya');
      expect(s[s.length - 1].agents).toContain('customer');
      for (const step of s) expect(step.label.length).toBeGreaterThan(0);
    }
  });
});

describe('canAcceptOrder', () => {
  const check = (m: number) => { const e = new SimEngine({ rng: mulberry32(1) }); e.jumpTo(m); return e.canAcceptOrder(); };

  it('boleh sampai 15:59, tidak boleh mulai 16:00', () => {
    expect(check(959)).toEqual({ ok: true });
    expect(check(960)).toEqual({ ok: false, reason: 'Di luar jam 08:00 sampai 16:00' });
  });

  it('tidak boleh saat istirahat atau rapat harian', () => {
    expect(check(720)).toEqual({ ok: false, reason: 'Sedang istirahat' });
    expect(check(900)).toEqual({ ok: false, reason: 'Sedang rapat harian' });
  });

  it('tidak boleh saat pesanan lain berjalan', () => {
    const e = new SimEngine({ rng: mulberry32(1) });
    e.jumpTo(600);
    e.acceptOrder('design');
    expect(e.canAcceptOrder()).toEqual({ ok: false, reason: 'Pesanan lain sedang berjalan' });
  });
});

describe('alur pesanan', () => {
  it.each(IDS)('%s dari 09:00 berjalan berurutan sampai selesai', (id) => {
    const { log, engine } = runOrder(id, 540);
    const n = ORDERS[id].steps.length;
    expect(log[0].e).toEqual({ type: 'order_started', order: id, title: ORDERS[id].title, steps: ORDERS[id].steps.map((s) => s.label) });
    const steps = log.filter((l) => l.e.type === 'order_step_changed').map((l) => (l.e as { stepIndex: number }).stepIndex);
    expect(steps).toEqual(Array.from({ length: n }, (_, i) => i));
    expect(log[log.length - 1].e).toEqual({ type: 'order_finished', order: id, cancelled: false });
    expect(engine.positionOf('customer')).toBeNull();
  });

  it.each(IDS)('%s yang diterima 15:59 selesai sebelum 17:00', (id) => {
    const { log } = runOrder(id, 959);
    const fin = log.find((l) => l.e.type === 'order_finished')!;
    expect(fin.e).toEqual({ type: 'order_finished', order: id, cancelled: false });
    expect(fin.minute).toBeLessThan(1020);
  });

  it.each(IDS)('%s yang diterima di akhir 15:59 tetap selesai sebelum 17:00 untuk banyak seed', (id) => {
    for (let seed = 1; seed <= 20; seed++) {
      const engine = new SimEngine({ rng: mulberry32(seed) });
      engine.jumpTo(959);
      while (engine.clock.minute < 959.95) engine.advance(1 / 60);
      expect(engine.canAcceptOrder()).toEqual({ ok: true });
      let fin: { minute: number; e: SimEvent } | undefined;
      const look = (out: SimEvent[]) => { for (const e of out) if (e.type === 'order_finished') fin = { minute: engine.clock.minute, e }; };
      look(engine.acceptOrder(id));
      for (let i = 0; i < 20000 && !fin; i++) look(engine.advance(1 / 60));
      expect({ seed, e: fin!.e }).toEqual({ seed, e: { type: 'order_finished', order: id, cancelled: false } });
      expect(fin!.minute).toBeLessThan(1018);   // sisa waktu minimal 2 menit
    }
  });

  it.each([
    [710, 720, 780, 'istirahat'],
    [890, 900, 930, 'rapat'],
  ] as const)('mulai %i ditunda selama %s sampai %s (%s) lalu lanjut', (start, from, to, reason) => {
    const { log } = runOrder('website', start);
    const steps = log.filter((l) => l.e.type === 'order_step_changed') as { minute: number; e: Extract<OrderEvent, { type: 'order_step_changed' }> }[];
    const during = steps.filter((l) => l.minute >= from && l.minute < to);
    expect(during.length).toBeGreaterThan(0);
    for (const l of during) expect(l.e.paused).toBe(reason);
    expect(new Set(during.map((l) => l.e.stepIndex)).size).toBe(1);
    const after = steps.filter((l) => l.minute >= to);
    expect(after[0].e.paused).toBeNull();
    expect(after[0].e.stepIndex).toBe(during[0].e.stepIndex);
    expect(after[after.length - 1].e.stepIndex).toBe(ORDERS.website.steps.length - 1);
    expect(log[log.length - 1].e).toEqual({ type: 'order_finished', order: 'website', cancelled: false });
  });

  it.each(IDS)('%s: agent langkah kerja terakhir sempat merayakan sebelum menuju ruang rapat', (id) => {
    const e = new SimEngine({ rng: mulberry32(3) });
    e.jumpTo(540);
    e.acceptOrder(id);
    let t = 0;
    let celebratedAt: number | null = null;
    let leftAt: number | null = null;
    for (let i = 0; i < 20000 && leftAt === null; i++) {
      t += 0.1;
      for (const ev of e.advance(0.1)) {
        if (ev.type !== 'agent_state_changed' || ev.agent !== 'david') continue;
        if (ev.activity === 'celebrating') celebratedAt = t;
        else if (celebratedAt !== null) leftAt = t;
      }
    }
    expect(celebratedAt).not.toBeNull();
    expect(leftAt! - celebratedAt!).toBeGreaterThanOrEqual(1.9);
  });

  it('pesanan kedua saat pesanan aktif ditolak', () => {
    const e = new SimEngine({ rng: mulberry32(1) });
    e.jumpTo(600);
    expect(e.acceptOrder('website').some((x) => x.type === 'order_started')).toBe(true);
    expect(e.acceptOrder('apk')).toEqual([]);
    for (let i = 0; i < 30; i++) expect(e.advance(0.1).some((x) => x.type === 'order_started')).toBe(false);
  });

  it.each(['restart', 'jumpTo'] as const)('%s saat pesanan aktif membatalkan pesanan', (how) => {
    const e = new SimEngine({ rng: mulberry32(1) });
    e.jumpTo(600);
    e.acceptOrder('apk');
    for (let i = 0; i < 30; i++) e.advance(0.1);
    expect(e.positionOf('customer')).not.toBeNull();
    const out = how === 'restart' ? e.restart() : e.jumpTo(800);
    expect(out).toContainEqual({ type: 'order_finished', order: 'apk', cancelled: true });
    expect(e.positionOf('customer')).toBeNull();
    expect(e.canAcceptOrder()).toEqual({ ok: true });
  });

  it('customer menunggu di sofa lobby saat pesanan ditunda', () => {
    const { engine } = (() => {
      const engine = new SimEngine({ rng: mulberry32(3) });
      engine.jumpTo(715);
      engine.acceptOrder('design');
      while (engine.clock.minute < 750) engine.advance(0.1);
      return { engine };
    })();
    const p = engine.positionOf('customer')!;
    expect(Math.floor(p.x)).toBe(28);
    expect(Math.floor(p.z)).toBe(22);
  });
});
