import { describe, expect, it } from 'vitest';
import { CHAT_LINES } from './chat';
import { SimEngine } from './engine';
import type { SimEvent, StaffId } from './types';

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Kalimat agent selama istirahat 12:00–12:40. */
function breakLines(pickLine?: (id: StaffId) => string | undefined) {
  const e = new SimEngine({ rng: mulberry32(7), pickLine });
  e.jumpTo(720);
  const said: Extract<SimEvent, { type: 'agent_said' }>[] = [];
  while (e.clock.minute < 760) {
    for (const ev of e.advance(0.1)) if (ev.type === 'agent_said') said.push(ev);
  }
  return said;
}

describe('SimEngine pickLine', () => {
  it('obrolan memakai kalimat dari pickLine bila ada', () => {
    const asked: StaffId[] = [];
    const said = breakLines((id) => { asked.push(id); return 'Kalimat AI'; });
    expect(said.some((s) => s.line === 'Kalimat AI')).toBe(true);
    expect(asked.length).toBeGreaterThan(0);
  });

  it('pickLine tanpa kalimat: kembali ke kalimat bawaan v1', () => {
    const said = breakLines(() => undefined).filter((s) => s.agent !== 'maya' || !s.line.includes('istirahat'));
    expect(said.length).toBeGreaterThan(0);
    for (const s of said) expect(CHAT_LINES[s.agent as StaffId]).toContain(s.line);
  });
});
