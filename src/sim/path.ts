import type { OfficeMap } from './map';
import type { Vec2 } from './types';

/**
 * A* 4 arah pada sel yang tidak terblokir.
 * Hasil: pusat sel yang dilalui setelah sel awal, sampai sel tujuan (inklusif).
 * Jika awal dan tujuan di sel yang sama: [tujuan]. Jika tak terjangkau: [].
 */
export function findPath(map: OfficeMap, from: Vec2, to: Vec2): Vec2[] {
  const sx = Math.floor(from.x), sz = Math.floor(from.z);
  const gx = Math.floor(to.x), gz = Math.floor(to.z);
  const free = (x: number, z: number) =>
    x >= 0 && z >= 0 && x < map.width && z < map.depth && !map.blocked[z][x];
  if (!free(sx, sz) || !free(gx, gz)) return [];
  const center = (k: number): Vec2 => ({ x: (k % map.width) + 0.5, z: Math.floor(k / map.width) + 0.5 });

  const start = sz * map.width + sx;
  const goal = gz * map.width + gx;
  if (start === goal) return [center(goal)];

  const h = (k: number) => Math.abs((k % map.width) - gx) + Math.abs(Math.floor(k / map.width) - gz);
  const g = new Map<number, number>([[start, 0]]);
  const came = new Map<number, number>();
  const open = new Set<number>([start]);
  const closed = new Set<number>();

  while (open.size > 0) {
    // ambil simpul dengan f terkecil (grid kecil, cukup pencarian linear)
    let cur = -1, best = Infinity;
    for (const k of open) {
      const fk = g.get(k)! + h(k);
      if (fk < best) { best = fk; cur = k; }
    }
    if (cur === goal) {
      const path: Vec2[] = [];
      for (let k = goal; k !== start; k = came.get(k)!) path.push(center(k));
      return path.reverse();
    }
    open.delete(cur);
    closed.add(cur);
    const cx = cur % map.width, cz = Math.floor(cur / map.width);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, nz = cz + dz;
      if (!free(nx, nz)) continue;
      const nk = nz * map.width + nx;
      if (closed.has(nk)) continue;
      const ng = g.get(cur)! + 1;
      if (ng < (g.get(nk) ?? Infinity)) {
        g.set(nk, ng);
        came.set(nk, cur);
        open.add(nk);
      }
    }
  }
  return [];
}
