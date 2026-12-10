import { describe, expect, it } from 'vitest';
import type { SimEvent } from '../../src/sim/types';
import { Memory } from './memory';

describe('Memory', () => {
  it('menyimpan 5 catatan terakhir per agent', () => {
    const m = new Memory();
    for (let i = 1; i <= 7; i++) m.push('alex', `catatan ${i}`);
    expect(m.recent('alex')).toEqual(['catatan 3', 'catatan 4', 'catatan 5', 'catatan 6', 'catatan 7']);
    expect(m.recent('rina')).toEqual([]);
  });

  it('mencatat dari event pesanan dan hasil', () => {
    const m = new Memory();
    const events: SimEvent[] = [
      { type: 'order_started', order: 'o1', title: 'Poster Hari Guru', steps: [] },
      { type: 'result_ready', agent: 'laras', order: 'o1', stepIndex: 3, summary: 'Poster jadi', resultId: 'o1-3-laras' },
      { type: 'order_finished', order: 'o1', cancelled: false },
    ];
    m.observe(events);
    expect(m.recent('laras')).toEqual(['Pesanan baru: Poster Hari Guru', 'Saya menyelesaikan: Poster jadi', 'Pesanan selesai']);
    expect(m.recent('ceo')).toEqual(['Pesanan baru: Poster Hari Guru', 'Pesanan selesai']);
    m.observe([{ type: 'order_finished', order: 'o2', cancelled: true }]);
    expect(m.recent('alex').at(-1)).toBe('Pesanan dibatalkan');
  });
});
