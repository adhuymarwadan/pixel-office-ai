import { describe, expect, it } from 'vitest';
import { SimClock } from './clock';
import { DAY_END, DAY_REAL_SECONDS, DAY_START } from './constants';

describe('SimClock', () => {
  it('mulai di 08:00', () => {
    expect(new SimClock().minute).toBe(DAY_START);
  });

  it('satu hari nyata penuh membawa jam ke 17:00', () => {
    const c = new SimClock();
    const r = c.advance(DAY_REAL_SECONDS);
    expect(c.minute).toBeCloseTo(DAY_END);
    expect(r.dayWrapped).toBe(false);
  });

  it('lewat 17:30 kembali ke awal hari dengan dayWrapped', () => {
    const c = new SimClock();
    c.advance(DAY_REAL_SECONDS);
    const r = c.advance(60); // +54 menit, melewati 1050
    expect(r.dayWrapped).toBe(true);
    expect(c.minute).toBeGreaterThanOrEqual(DAY_START);
    expect(c.minute).toBeLessThan(DAY_END);
  });

  it('tidak bergerak saat dijeda', () => {
    const c = new SimClock();
    c.paused = true;
    const r = c.advance(10);
    expect(c.minute).toBe(DAY_START);
    expect(r.dayWrapped).toBe(false);
  });

  it('jumpTo di luar rentang hari jatuh ke dalam [480, 1020)', () => {
    const c = new SimClock();
    c.jumpTo(2000);
    expect(c.minute).toBeGreaterThanOrEqual(DAY_START);
    expect(c.minute).toBeLessThan(DAY_END);
    c.jumpTo(0);
    expect(c.minute).toBe(DAY_START);
  });

  it('jumpTo di dalam rentang memakai menit itu', () => {
    const c = new SimClock();
    c.jumpTo(720);
    expect(c.minute).toBe(720);
  });

  it('restart kembali ke 08:00', () => {
    const c = new SimClock();
    c.advance(100);
    c.restart();
    expect(c.minute).toBe(DAY_START);
  });
});
