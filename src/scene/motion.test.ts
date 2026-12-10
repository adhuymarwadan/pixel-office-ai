import { describe, expect, it } from 'vitest';
import { stepWalker, yawDelta, type Walker } from './motion';

const start = (): Walker => ({ pos: { x: 0.5, z: 0.5 }, yaw: 0, path: [{ x: 1.5, z: 0.5 }] });

describe('stepWalker', () => {
  it('maju 3 sel per detik menyusuri path dan menghadap arah jalan', () => {
    const w = stepWalker(start(), 0.1);
    expect(w.pos.x).toBeCloseTo(0.8);
    expect(w.pos.z).toBeCloseTo(0.5);
    expect(w.yaw).toBeCloseTo(Math.PI / 2); // menghadap +x
    expect(w.path.length).toBe(1);
  });

  it('cukup lama: berhenti di titik terakhir dan path kosong', () => {
    const w = stepWalker({ pos: { x: 0.5, z: 0.5 }, yaw: 0, path: [{ x: 1.5, z: 0.5 }, { x: 1.5, z: 1.5 }] }, 5);
    expect(w.pos).toEqual({ x: 1.5, z: 1.5 });
    expect(w.path).toEqual([]);
    expect(w.yaw).toBeCloseTo(0); // langkah terakhir menuju +z
  });

  it('melewati titik di tengah langkah tanpa melambat', () => {
    const w = stepWalker({ pos: { x: 0.5, z: 0.5 }, yaw: 0, path: [{ x: 1.5, z: 0.5 }, { x: 1.5, z: 1.5 }] }, 0.5);
    expect(w.pos.x).toBeCloseTo(1.5);
    expect(w.pos.z).toBeCloseTo(1.0);
    expect(w.path.length).toBe(1);
  });

  it('dt 0 tidak mengubah apa pun', () => {
    const s = start();
    expect(stepWalker(s, 0)).toEqual(s);
  });

  it('tidak mengubah walker asli', () => {
    const s = start();
    stepWalker(s, 0.1);
    expect(s).toEqual(start());
  });

  it('memakai kecepatan yang diberikan', () => {
    expect(stepWalker(start(), 0.1, 5).pos.x).toBeCloseTo(1.0);
  });
});

describe('yawDelta', () => {
  it('mengambil arah putar terpendek', () => {
    expect(yawDelta(3.1, -3.1)).toBeCloseTo(2 * Math.PI - 6.2, 5);
    expect(Math.abs(yawDelta(3.1, -3.1))).toBeLessThan(0.1);
    expect(yawDelta(0, 1)).toBeCloseTo(1);
    expect(yawDelta(1, 0)).toBeCloseTo(-1);
  });

  it('hasil selalu dalam (-π, π]', () => {
    for (const [a, b] of [[0, Math.PI], [0, -Math.PI], [10, -10], [-7, 7]]) {
      const d = yawDelta(a, b);
      expect(d).toBeGreaterThan(-Math.PI);
      expect(d).toBeLessThanOrEqual(Math.PI);
    }
  });
});
