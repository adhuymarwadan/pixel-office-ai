import { WALK_CELLS_PER_SECOND } from '../sim/constants';
import type { Vec2 } from '../sim/types';

/** Posisi tampilan satu karakter. yaw = rotasi y; 0 menghadap +z, π/2 menghadap +x. */
export interface Walker { pos: Vec2; yaw: number; path: Vec2[] }

const TAU = Math.PI * 2;

/** Maju menyusuri path, menghadap arah jalan, membuang titik yang sudah dicapai. Tidak mengubah w. */
export function stepWalker(w: Walker, dtSeconds: number, speed = WALK_CELLS_PER_SECOND): Walker {
  if (!(dtSeconds > 0) || w.path.length === 0) return w;
  let pos = { ...w.pos };
  let yaw = w.yaw;
  const path = w.path.slice();
  let rem = speed * dtSeconds;
  while (rem > 0 && path.length > 0) {
    const t = path[0];
    const dx = t.x - pos.x, dz = t.z - pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 1e-9) yaw = Math.atan2(dx, dz);
    if (d <= rem) {
      pos = { x: t.x, z: t.z };
      path.shift();
      rem -= d;
    } else {
      pos = { x: pos.x + (dx / d) * rem, z: pos.z + (dz / d) * rem };
      rem = 0;
    }
  }
  return { pos, yaw, path };
}

/** Selisih sudut terpendek dari `from` ke `to`, dalam (-π, π]. */
export function yawDelta(from: number, to: number): number {
  let d = (((to - from) % TAU) + TAU) % TAU;
  if (d > Math.PI) d -= TAU;
  return d;
}
