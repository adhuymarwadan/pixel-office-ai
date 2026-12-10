import * as THREE from 'three';
import type { Furniture, OfficeMap } from '../sim/map';
import type { RoomId } from '../sim/types';

/*
 * Model kantor dari kotak, dalam koordinat grid: sel (x, z) menempati [x, x+1] × [z, z+1], lantai di y = 0.
 * Objek berlabel memakai userData.kind (dan room untuk perabot, side untuk dinding).
 */

const EDGE = new THREE.LineBasicMaterial({ color: 0x222222 });
const materials = new Map<number, THREE.MeshLambertMaterial>();
const mat = (c: number) => {
  let m = materials.get(c);
  if (!m) { m = new THREE.MeshLambertMaterial({ color: c }); materials.set(c, m); }
  return m;
};

/** Kotak berpusat di (x, y, z) dengan garis tepi gelap. */
export function box(
  parent: THREE.Object3D, w: number, h: number, d: number, color: number,
  x: number, y: number, z: number, opts: { edge?: boolean; basic?: boolean } = {},
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(geo, opts.basic ? new THREE.MeshBasicMaterial({ color }) : mat(color));
  m.position.set(x, y, z);
  if (opts.edge !== false) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), EDGE));
  parent.add(m);
  return m;
}

const OUTER_WALL_H = 2.4;   // dinding luar belakang dan kiri
const INNER_WALL_H = 1.0;   // sekat antar ruang dibuat rendah agar isi ruang di belakangnya terlihat
const WALL_T = 0.25;
const WALL_COLOR = 0xd9cbb0;
const WALL_BASE = 0x6b5a44;

const FLOOR_COLOR: Record<RoomId, number> = {
  tech: 0xeadfc8, design: 0xf2e2d2, research: 0xe4dcc6, management: 0xe9d9bf,
  meeting: 0xe6d8c2, lounge: 0xeedccb, lobby: 0xe8e1d0,
};

/** Tekstur papan catur 2×2 piksel: satu kotak per sel lantai. */
function checker(): THREE.DataTexture {
  const d = new Uint8Array([255, 255, 255, 255, 236, 230, 218, 255, 236, 230, 218, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(d, 2, 2, THREE.RGBAFormat);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

function floors(map: OfficeMap, g: THREE.Group): void {
  // alas gelap sedikit lebih besar dari kantor: menjadi garis tepi diorama
  const base = box(g, map.width + 0.3, 0.3, map.depth + 0.3, 0x34324a, map.width / 2, -0.16, map.depth / 2);
  base.userData.kind = 'base';
  const tex = checker();
  const plane = (x0: number, z0: number, w: number, d: number, color: number) => {
    const t = tex.clone();
    t.repeat.set(w / 2, d / 2);
    t.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), new THREE.MeshLambertMaterial({ color, map: t }));
    m.position.set(x0 + w / 2, -0.01, z0 + d / 2);
    m.userData.kind = 'floor';
    g.add(m);
  };
  for (const [id, r] of Object.entries(map.rooms) as [RoomId, OfficeMap['rooms'][RoomId]][]) {
    plane(r.x0, r.z0, r.x1 - r.x0 + 1, r.z1 - r.z0 + 1, FLOOR_COLOR[id]);
  }
  for (const d of map.doors) plane(Math.floor(d.x), Math.floor(d.z), 1, 1, 0xdfd0b2);
}

/** Dinding belakang (baris z0-1) dan kiri (kolom x0-1) tiap ruang, terputus di sel pintu. */
function walls(map: OfficeMap, g: THREE.Group): void {
  const door = new Set(map.doors.map((d) => `${Math.floor(d.x)},${Math.floor(d.z)}`));
  const runs = (cells: [number, number][]) => {
    const out: [number, number][][] = [];
    let cur: [number, number][] = [];
    for (const c of cells) {
      if (door.has(`${c[0]},${c[1]}`)) { if (cur.length) out.push(cur); cur = []; } else cur.push(c);
    }
    if (cur.length) out.push(cur);
    return out;
  };
  const wall = (side: 'back' | 'left', cells: [number, number][], h: number) => {
    const [x0, z0] = cells[0];
    const [x1, z1] = cells[cells.length - 1];
    const w = new THREE.Group();
    w.userData = { kind: 'wall', side };
    if (side === 'back') {
      const len = x1 - x0 + 1;
      box(w, len, h, WALL_T, WALL_COLOR, x0 + len / 2, h / 2, z0 + 0.5);
      box(w, len, 0.2, WALL_T + 0.06, WALL_BASE, x0 + len / 2, 0.1, z0 + 0.5, { edge: false });
    } else {
      const len = z1 - z0 + 1;
      box(w, WALL_T, h, len, WALL_COLOR, x0 + 0.5, h / 2, z0 + len / 2);
      box(w, WALL_T + 0.06, 0.2, len, WALL_BASE, x0 + 0.5, 0.1, z0 + len / 2, { edge: false });
    }
    g.add(w);
  };
  for (const r of Object.values(map.rooms)) {
    const bz = r.z0 - 1, lx = r.x0 - 1;
    const back: [number, number][] = [];
    for (let x = r.x0 - 1; x <= r.x1; x++) back.push([x, bz]);
    const left: [number, number][] = [];
    for (let z = r.z0; z <= r.z1; z++) left.push([lx, z]);
    for (const run of runs(back)) wall('back', run, bz === 0 ? OUTER_WALL_H : INNER_WALL_H);
    for (const run of runs(left)) wall('left', run, lx === 0 ? OUTER_WALL_H : INNER_WALL_H);
  }
  // jendela di dinding luar
  for (const r of Object.values(map.rooms)) {
    if (r.z0 === 1) for (let x = r.x0 + 2; x + 2 <= r.x1; x += 5) box(g, 1.8, 0.9, 0.04, 0x9ad3f0, x + 1, 1.5, 0.66, { basic: true });
    if (r.x0 === 1) for (let z = r.z0 + 2; z + 2 <= r.z1; z += 5) box(g, 0.04, 0.9, 1.8, 0x9ad3f0, 0.66, 1.5, z + 1, { basic: true });
  }
}

/** Papan bertulisan (hanya di peramban; di node cukup pelat warna). */
function sign(parent: THREE.Object3D, text: string, w: number, h: number, x: number, y: number, z: number): void {
  const plate = box(parent, w, h, 0.06, 0xf4c542, x, y, z);
  if (typeof document === 'undefined') return;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 32;
  const ctx = c.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#F4C542'; ctx.fillRect(0, 0, 128, 32);
  ctx.fillStyle = '#222'; ctx.font = 'bold 20px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 64, 17);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.96, h * 0.9), new THREE.MeshBasicMaterial({ map: t }));
  face.position.set(0, 0, 0.035);
  plate.add(face);
}

const SWATCH = [0xf9a8d4, 0xfde68a, 0xa7f3d0, 0xbfdbfe];
const BOOKS = [0xdc2626, 0x2563eb, 0x16a34a, 0xf59e0b, 0x7c3aed, 0x0891b2];

function furniture(f: Furniture): THREE.Group {
  const g = new THREE.Group();
  g.userData = { kind: f.kind, room: f.room, x: f.x, z: f.z };
  const cx = f.x + f.w / 2, cz = f.z + f.d / 2;
  const legs = (top: number, color: number, inset = 0.15) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      box(g, 0.08, top, 0.08, color, cx + sx * (f.w / 2 - inset), top / 2, cz + sz * (f.d / 2 - inset));
    }
  };
  switch (f.kind) {
    case 'desk': {
      const top = f.room === 'management' && f.x < 5 ? 0x8a6642 : 0xa47c52; // meja CEO lebih gelap
      box(g, f.w - 0.1, 0.08, f.d - 0.1, top, cx, 0.78, cz);
      legs(0.74, 0x8a6642);
      box(g, 0.9, 0.55, 0.06, 0x222222, cx, 1.14, cz - 0.25);
      box(g, 0.8, 0.45, 0.01, 0x4aa3df, cx, 1.14, cz - 0.215, { edge: false, basic: true });
      box(g, 0.12, 0.2, 0.1, 0x333333, cx, 0.92, cz - 0.25);
      box(g, 0.6, 0.03, 0.22, 0xcbd5e1, cx, 0.835, cz + 0.18);
      // kursi di sel duduk (depan meja); sandaran rendah agar agent tetap terlihat
      box(g, 0.55, 0.08, 0.55, 0x374151, cx, 0.44, cz + 1);
      box(g, 0.08, 0.4, 0.08, 0x222222, cx, 0.2, cz + 1);
      box(g, 0.55, 0.35, 0.08, 0x374151, cx, 0.65, cz + 1.3);
      break;
    }
    case 'moodboard': {
      box(g, f.w - 0.4, 1.0, 0.08, 0xffffff, cx, 1.1, cz);
      box(g, 0.08, 0.6, 0.08, 0x6b4f3a, f.x + 0.4, 0.3, cz);
      box(g, 0.08, 0.6, 0.08, 0x6b4f3a, f.x + f.w - 0.4, 0.3, cz);
      for (let i = 0; i < 8; i++) {
        box(g, 0.45, 0.35, 0.02, SWATCH[i % 4], f.x + 0.6 + i * 0.6, i % 2 ? 0.95 : 1.3, cz + 0.05, { edge: false });
      }
      break;
    }
    case 'bookshelf': {
      box(g, f.w - 0.2, 1.6, 0.5, 0x6b4f3a, cx, 0.8, cz);
      for (const y of [0.45, 1.05]) {
        for (let i = 0; i < Math.floor((f.w - 0.6) / 0.22); i++) {
          box(g, 0.16, 0.42, 0.04, BOOKS[(i + (y > 1 ? 3 : 0)) % BOOKS.length], f.x + 0.4 + i * 0.22, y, cz + 0.26, { edge: false });
        }
      }
      break;
    }
    case 'meetingTable': {
      box(g, f.w - 0.3, 0.1, f.d - 0.3, 0x7a5c3e, cx, 0.78, cz);
      legs(0.74, 0x5a4630, 0.4);
      break;
    }
    case 'whiteboard': {
      box(g, f.w - 0.4, 1.1, 0.06, 0xffffff, cx, 1.35, cz);
      box(g, f.w - 0.4, 0.06, 0.18, 0x9ca3af, cx, 0.8, cz + 0.06);
      box(g, 1.0, 0.05, 0.01, 0x2563eb, cx - 0.6, 1.55, cz + 0.035, { edge: false });
      box(g, 0.7, 0.05, 0.01, 0xdc2626, cx + 0.3, 1.35, cz + 0.035, { edge: false });
      box(g, 1.2, 0.05, 0.01, 0x16a34a, cx - 0.2, 1.15, cz + 0.035, { edge: false });
      for (const x of [f.x + 0.3, f.x + f.w - 0.3]) box(g, 0.08, 1.9, 0.08, 0x6b7280, x, 0.95, cz);
      break;
    }
    case 'sofa': {
      // sofa lobby menghadap ke dalam (sandaran di depan); sofa istirahat menghadap kamera (sandaran di belakang)
      const backZ = f.room === 'lobby' ? cz + 0.35 : cz - 0.35;
      box(g, f.w - 0.2, 0.4, f.d - 0.2, 0xc0675a, cx, 0.2, cz);
      box(g, f.w - 0.2, 0.55, 0.18, 0xa9544a, cx, 0.65, backZ);
      box(g, 0.2, 0.3, f.d - 0.2, 0xa9544a, f.x + 0.2, 0.55, cz);
      box(g, 0.2, 0.3, f.d - 0.2, 0xa9544a, f.x + f.w - 0.2, 0.55, cz);
      break;
    }
    case 'coffeeTable': {
      box(g, f.w - 0.4, 0.32, f.d - 0.3, 0x7a5c3e, cx, 0.16, cz);
      box(g, 0.18, 0.12, 0.18, 0xf4c542, cx - 0.2, 0.38, cz);
      break;
    }
    case 'roundTable': {
      // "bundar" dari dua kotak bersilang
      box(g, f.w - 0.4, 0.1, f.d - 0.8, 0x7a5c3e, cx, 0.75, cz);
      box(g, f.w - 1.0, 0.1, f.d - 0.2, 0x7a5c3e, cx, 0.75, cz);
      box(g, 0.25, 0.7, 0.25, 0x5a4630, cx, 0.35, cz);
      box(g, 0.16, 0.14, 0.16, 0xffffff, cx + 0.4, 0.87, cz - 0.2);
      break;
    }
    case 'pantryCounter': {
      box(g, f.w - 0.1, 0.9, f.d - 0.2, 0xb8a88a, cx, 0.45, cz);
      box(g, f.w - 0.05, 0.06, f.d - 0.1, 0x8a7a5e, cx, 0.93, cz);
      box(g, 0.5, 0.45, 0.35, 0x333333, f.x + 1, 1.18, cz);
      box(g, 0.14, 0.14, 0.14, 0xffffff, f.x + 1.6, 1.03, cz);
      box(g, 0.14, 0.14, 0.14, 0xf4c542, f.x + 1.9, 1.03, cz);
      break;
    }
    case 'plant': {
      box(g, 0.4, 0.4, 0.4, 0x8a6642, cx, 0.2, cz);
      box(g, 0.6, 0.6, 0.6, 0x5e9b5e, cx, 0.7, cz);
      box(g, 0.35, 0.3, 0.35, 0x6fb36f, cx, 1.12, cz);
      break;
    }
    case 'orderDesk': {
      box(g, f.w - 0.1, 0.95, f.d - 0.2, 0xa47c52, cx, 0.475, cz);
      box(g, f.w, 0.06, f.d, 0xc49a6c, cx, 0.98, cz);
      for (const x of [cx - 1.3, cx + 1.3]) box(g, 0.08, 0.8, 0.08, 0x6b4f3a, x, 1.4, cz);
      sign(g, 'PESANAN', 2.8, 0.55, cx, 1.85, cz);
      break;
    }
    default:
      box(g, f.w - 0.1, 0.8, f.d - 0.1, 0x9ca3af, cx, 0.4, cz);
  }
  return g;
}

/** Bangku sederhana di kursi rapat. */
function meetingChairs(map: OfficeMap, g: THREE.Group): void {
  for (const s of map.meetingSeats) {
    box(g, 0.5, 0.08, 0.5, 0x5a4630, s.x, 0.44, s.z);
    box(g, 0.08, 0.4, 0.08, 0x222222, s.x, 0.2, s.z);
  }
}

export function buildOffice(map: OfficeMap): THREE.Group {
  const g = new THREE.Group();
  g.name = 'office';
  floors(map, g);
  walls(map, g);
  meetingChairs(map, g);
  for (const f of map.furniture) g.add(furniture(f));
  return g;
}

/** Buang geometri, material, dan tekstur semua mesh di bawah root. */
export function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mt of mats) {
      for (const v of Object.values(mt)) if (v instanceof THREE.Texture) v.dispose();
      mt.dispose();
    }
  });
}
