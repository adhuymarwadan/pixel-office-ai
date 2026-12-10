import { describe, expect, it } from 'vitest';
import { OFFICE } from './map';
import { findPath } from './path';
import type { Vec2 } from './types';

const isBlocked = (p: Vec2) => OFFICE.blocked[Math.floor(p.z)][Math.floor(p.x)];
const sameCell = (a: Vec2, b: Vec2) => Math.floor(a.x) === Math.floor(b.x) && Math.floor(a.z) === Math.floor(b.z);

function expectWalkable(from: Vec2, to: Vec2) {
  const path = findPath(OFFICE, from, to);
  expect(path.length).toBeGreaterThan(0);
  expect(sameCell(path[path.length - 1], to)).toBe(true);
  let prev = from;
  for (const p of path) {
    expect(isBlocked(p)).toBe(false);
    // langkah 4 arah: tepat satu sel bertetangga
    expect(Math.abs(Math.floor(p.x) - Math.floor(prev.x)) + Math.abs(Math.floor(p.z) - Math.floor(prev.z))).toBe(1);
    prev = p;
  }
}

describe('findPath', () => {
  it('dari pintu masuk menjangkau semua titik penting tanpa sel terblokir', () => {
    const targets = [
      ...Object.values(OFFICE.desk), ...OFFICE.meetingSeats, ...OFFICE.loungeSpots,
      OFFICE.pesananDesk, OFFICE.lobbySofa, OFFICE.handoverSpot,
    ];
    for (const t of targets) expectWalkable(OFFICE.entrance, t);
  });

  it('mengembalikan [] jika tujuan terblokir', () => {
    const desk = OFFICE.furniture.find((f) => f.kind === 'desk')!;
    expect(findPath(OFFICE, OFFICE.entrance, { x: desk.x + 0.5, z: desk.z + 0.5 })).toEqual([]);
  });

  it('jalan antar ruang melewati pintu', () => {
    const path = findPath(OFFICE, OFFICE.desk.alex, OFFICE.desk.sarah);
    expect(path.some((p) => OFFICE.doors.some((d) => sameCell(p, d)))).toBe(true);
  });

  it('memakai pusat sel', () => {
    const path = findPath(OFFICE, OFFICE.entrance, OFFICE.handoverSpot);
    for (const p of path) {
      expect(p.x % 1).toBeCloseTo(0.5);
      expect(p.z % 1).toBeCloseTo(0.5);
    }
  });
});
