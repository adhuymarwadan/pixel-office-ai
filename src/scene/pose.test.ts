import { describe, expect, it } from 'vitest';
import type { Activity, AgentId } from '../sim/types';
import { poseFor } from './pose';

const STAFF: AgentId[] = ['ceo', 'maya', 'alex', 'rina', 'bima', 'raka', 'sarah', 'laras', 'michael', 'david'];
const ACTIVITIES: Activity[] = ['absent', 'walking', 'working', 'thinking', 'discussing', 'chatting', 'meeting', 'waiting', 'celebrating'];

describe('poseFor', () => {
  it('berjalan: kaki kiri dan kanan berayun berlawanan', () => {
    const p = poseFor('walking', 'alex', 0.25);
    expect(p.legL).not.toBe(p.legR);
  });

  it('berpikir: tangan kanan ke kepala', () => {
    expect(poseFor('thinking', 'alex', 0.5).armR).toBeGreaterThanOrEqual(2);
  });

  it('merayakan: kedua lengan terangkat', () => {
    const p = poseFor('celebrating', 'alex', 0.5);
    expect(p.armL).toBeGreaterThanOrEqual(2);
    expect(p.armR).toBeGreaterThanOrEqual(2);
  });

  it('bekerja: gerakan tiap peran berbeda (minimal 9 dari 10)', () => {
    const series = STAFF.map((id) => {
      const s: string[] = [];
      for (let i = 0; i <= 20; i++) {
        const p = poseFor('working', id, i * 0.1);
        s.push([p.armL, p.armR, p.legL, p.legR, p.headTilt, p.bob].map((v) => v.toFixed(3)).join(','));
      }
      return s.join('|');
    });
    expect(new Set(series).size).toBeGreaterThanOrEqual(9);
  });

  it('selalu menghasilkan angka yang wajar untuk semua aktivitas', () => {
    for (const a of ACTIVITIES) for (const id of [...STAFF, 'customer' as const]) for (const t of [0, 0.37, 1.9, 123.4]) {
      const p = poseFor(a, id, t);
      for (const v of Object.values(p)) {
        expect(Number.isFinite(v)).toBe(true);
        expect(Math.abs(v)).toBeLessThan(Math.PI);
      }
    }
  });
});

describe('shownActivity', () => {
  it('berjalan selama masih ada jalur; setelah jalur habis aktivitas walking tampil diam berdiri', async () => {
    const { shownActivity } = await import('./pose');
    expect(shownActivity('working', true, false)).toBe('walking');
    expect(shownActivity('walking', false, false)).toBe('waiting');
  });

  it('rapat duduk hanya di kursi rapat; di luar kursi tampil berdiri berdiskusi', async () => {
    const { shownActivity } = await import('./pose');
    expect(shownActivity('meeting', false, true)).toBe('meeting');
    expect(shownActivity('meeting', false, false)).toBe('discussing');
    expect(shownActivity('working', false, false)).toBe('working');
  });
});

describe('sofa lobby', () => {
  const front = { x: 28.5, z: 22.5 };

  it('customer menunggu di depan sofa duduk di dudukan sofa', async () => {
    const { sofaSeat } = await import('./pose');
    const seat = sofaSeat('waiting', false, front, front)!;
    expect(seat.x).toBe(28.5);
    expect(seat.z).toBeGreaterThan(23);
    expect(seat.z).toBeLessThan(23.6);
  });

  it('tidak duduk saat berjalan, beraktivitas lain, atau di tempat lain', async () => {
    const { sofaSeat } = await import('./pose');
    expect(sofaSeat('waiting', true, front, front)).toBeNull();
    expect(sofaSeat('chatting', false, front, front)).toBeNull();
    expect(sofaSeat('waiting', false, { x: 10.5, z: 10.5 }, front)).toBeNull();
  });

  it('pose di sofa: duduk', async () => {
    const { sofaPose } = await import('./pose');
    const p = sofaPose(1);
    expect(p.legL).toBeCloseTo(Math.PI / 2);
    expect(p.legR).toBeCloseTo(Math.PI / 2);
  });
});
