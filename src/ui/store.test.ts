import { describe, expect, it } from 'vitest';
import { initialState, reduce } from './store';

const started = reduce(initialState, { type: 'order_started', order: 'apk', title: 'Aplikasi Android (APK)', steps: ['a', 'b', 'c', 'd'] });

describe('reduce', () => {
  it('keadaan awal: 08:00, semua agent belum datang, tanpa pesanan', () => {
    expect(initialState.minute).toBe(480);
    expect(initialState.agents.ceo.activity).toBe('absent');
    expect(initialState.agents.customer.activity).toBe('absent');
    expect(initialState.order).toBeNull();
    expect(initialState.selected).toBeNull();
  });

  it('clock_tick mengubah minute dan phase', () => {
    const s = reduce(initialState, { type: 'clock_tick', minute: 725, phase: 'break' });
    expect(s.minute).toBe(725);
    expect(s.phase).toBe('break');
  });

  it('agent_state_changed mengisi aktivitas, teks, dan ruangan', () => {
    const s = reduce(initialState, { type: 'agent_state_changed', agent: 'alex', activity: 'working', room: 'tech', text: 'Mengetik', path: [], snap: false });
    expect(s.agents.alex).toMatchObject({ activity: 'working', room: 'tech', text: 'Mengetik' });
    expect(s.agents.rina.activity).toBe('absent');
  });

  it('agent_said mengisi lastSaid', () => {
    const s = reduce(initialState, { type: 'agent_said', agent: 'rina', line: 'Halo' });
    expect(s.agents.rina.lastSaid).toBe('Halo');
  });

  it('order_started membuat pesanan dengan semua langkah belum selesai', () => {
    expect(started.order).toEqual({
      id: 'apk', title: 'Aplikasi Android (APK)', current: 0, paused: null,
      steps: ['a', 'b', 'c', 'd'].map((label) => ({ label, done: false })),
    });
  });

  it('order_step_changed menandai langkah sebelumnya selesai', () => {
    const s = reduce(started, { type: 'order_step_changed', order: 'apk', stepIndex: 2, paused: null });
    expect(s.order!.steps.map((x) => x.done)).toEqual([true, true, false, false]);
    expect(s.order!.current).toBe(2);
  });

  it('paused tersimpan', () => {
    const s = reduce(started, { type: 'order_step_changed', order: 'apk', stepIndex: 1, paused: 'istirahat' });
    expect(s.order!.paused).toBe('istirahat');
  });

  it('order_finished mengosongkan pesanan, juga saat dibatalkan', () => {
    expect(reduce(started, { type: 'order_finished', order: 'apk', cancelled: false }).order).toBeNull();
    expect(reduce(started, { type: 'order_finished', order: 'apk', cancelled: true }).order).toBeNull();
  });

  it('tidak mengubah keadaan lama', () => {
    reduce(initialState, { type: 'clock_tick', minute: 600, phase: 'work' });
    expect(initialState.minute).toBe(480);
  });

  it('chat_message ditambahkan tanpa ganda dan dibatasi 50', () => {
    const m = (i: number) => ({ type: 'chat_message' as const, id: `c${i}`, from: 'user' as const, text: `p${i}`, attachments: [] });
    let s = reduce(initialState, m(1));
    s = reduce(s, m(1));
    expect(s.chat.map((c) => c.id)).toEqual(['c1']);
    for (let i = 2; i <= 60; i++) s = reduce(s, m(i));
    expect(s.chat).toHaveLength(50);
    expect(s.chat[0].id).toBe('c11');
  });

  it('result_ready disimpan sebagai hasil terakhir agent', () => {
    const s = reduce(initialState, { type: 'result_ready', agent: 'alex', order: 'o1', stepIndex: 4, summary: 'Halaman selesai', resultId: 'o1-4-alex' });
    expect(s.agents.alex.lastResult).toEqual({ resultId: 'o1-4-alex', summary: 'Halaman selesai' });
  });

  it('cost_updated mengisi meter biaya', () => {
    expect(initialState.cost).toBeNull();
    const s = reduce(initialState, { type: 'cost_updated', spentUsd: 0.5, todayUsd: 0.1, budgetUsd: 3.5, stopped: false });
    expect(s.cost).toEqual({ spentUsd: 0.5, todayUsd: 0.1, budgetUsd: 3.5, stopped: false });
  });
});
