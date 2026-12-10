import { describe, expect, it } from 'vitest';
import { SimEngine } from './engine';
import type { OrderPlan, SimEvent } from './types';

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PLAN: OrderPlan = {
  id: 'o1', title: 'Landing page pendidikan',
  steps: [{ agent: 'michael', task: 'Menyusun kebutuhan' }, { agent: 'alex', task: 'Membuat HTML' }],
};

type StepEvent = Extract<SimEvent, { type: 'order_step_changed' }>;
type StateEvent = Extract<SimEvent, { type: 'agent_state_changed' }>;

function engineAt(minute: number): SimEngine {
  const e = new SimEngine({ rng: mulberry32(3) });
  e.jumpTo(minute);
  return e;
}

describe('acceptPlan', () => {
  it('membuat langkah dari rencana', () => {
    const out = engineAt(540).acceptPlan(PLAN, { gated: true });
    const started = out.find((e) => e.type === 'order_started') as Extract<SimEvent, { type: 'order_started' }>;
    expect(started.order).toBe('o1');
    expect(started.title).toBe('Landing page pendidikan');
    expect(started.steps).toHaveLength(6);
    expect(started.steps[2]).toBe('Michael: Menyusun kebutuhan');
    expect(started.steps[3]).toBe('Alex: Membuat HTML');
  });

  it('langkah kerja bergerbang tidak selesai tanpa releaseStep', () => {
    const e = engineAt(540);
    e.acceptPlan(PLAN, { gated: true });
    let last = 0;
    for (let i = 0; i < 1200; i++) {
      for (const ev of e.advance(0.1)) if (ev.type === 'order_step_changed') last = (ev as StepEvent).stepIndex;
    }
    expect(last).toBe(2);
  });

  it('release yang datang lebih awal tetap dipakai sampai pesanan selesai', () => {
    const e = engineAt(540);
    e.acceptPlan(PLAN, { gated: true });
    e.releaseStep(2);
    e.releaseStep(3);
    let fin: SimEvent | undefined;
    for (let i = 0; i < 6000 && !fin; i++) fin = e.advance(0.1).find((ev) => ev.type === 'order_finished');
    expect(fin).toEqual({ type: 'order_finished', order: 'o1', cancelled: false });
  });

  it('ditolak bila tidak bisa menerima pesanan', () => {
    expect(engineAt(750).acceptPlan(PLAN, { gated: true })).toEqual([]);
  });
});

describe('setAiStatus', () => {
  it('agent yang sudah tiba tampil berpikir lalu mengetik', () => {
    const e = engineAt(540);
    e.acceptPlan(PLAN, { gated: true });
    let arrived = false;
    for (let i = 0; i < 3000 && !arrived; i++) {
      arrived = e.advance(0.1).some((ev) => ev.type === 'agent_state_changed' && ev.agent === 'michael' && ev.activity === 'working');
    }
    expect(arrived).toBe(true);
    const pending = e.setAiStatus('michael', 'pending', 'Menyusun kebutuhan').find((ev) => ev.type === 'agent_state_changed') as StateEvent;
    expect(pending.activity).toBe('thinking');
    expect(pending.text).toBe('Berpikir: Menyusun kebutuhan');
    const typing = e.setAiStatus('michael', 'streaming', 'Menyusun kebutuhan').find((ev) => ev.type === 'agent_state_changed') as StateEvent;
    expect(typing.activity).toBe('working');
    expect(typing.text).toBe('Mengetik: Menyusun kebutuhan');
  });
});

describe('setPlanning', () => {
  it('CEO menyusun rencana di mejanya dan pesanan lain ditolak', () => {
    const e = engineAt(540);
    const out = e.setPlanning(true);
    expect(e.canAcceptOrder()).toEqual({ ok: false, reason: 'CEO sedang menyusun rencana' });
    expect(out).toContainEqual(expect.objectContaining({ type: 'agent_state_changed', agent: 'ceo', activity: 'thinking', text: 'Menyusun rencana pesanan' }));
    let lastCeo: StateEvent | undefined;
    for (let i = 0; i < 300; i++) {
      for (const ev of e.advance(0.1)) if (ev.type === 'agent_state_changed' && ev.agent === 'ceo') lastCeo = ev;
    }
    expect(lastCeo === undefined || lastCeo.activity === 'thinking').toBe(true);
    e.setPlanning(false);
    expect(e.canAcceptOrder()).toEqual({ ok: true });
  });
});

describe('snapshot', () => {
  it('memuat jam, keadaan tiap agent, dan pesanan yang berjalan', () => {
    const e = engineAt(540);
    e.acceptPlan(PLAN, { gated: true });
    for (let i = 0; i < 50; i++) e.advance(0.1);
    const snap = e.snapshot();
    expect(snap[0]).toEqual({ type: 'clock_tick', minute: Math.floor(e.clock.minute), phase: 'work' });
    const states = snap.filter((ev): ev is StateEvent => ev.type === 'agent_state_changed' && (ev.snap || ev.activity === 'absent'));
    expect(states).toHaveLength(11);
    expect(new Set(states.map((s) => s.agent)).size).toBe(11);
    for (const s of states) {
      if (s.activity === 'absent') expect(e.positionOf(s.agent)).toBeNull();
      else expect(s.path[0]).toEqual(e.positionOf(s.agent));
    }
    expect(snap.some((ev) => ev.type === 'order_started')).toBe(true);
    expect(snap.some((ev) => ev.type === 'order_step_changed')).toBe(true);
  });
});
