import type { AgentId, RoomId, Vec2 } from './types';

/** Perabot: menutup sel [x, x+w) × [z, z+d). */
export interface Furniture { kind: string; room: RoomId; x: number; z: number; w: number; d: number }

export interface OfficeMap {
  width: number; depth: number; blocked: boolean[][];               // blocked[z][x]
  rooms: Record<RoomId, { x0: number; z0: number; x1: number; z1: number }>;
  doors: Vec2[]; entrance: Vec2;                                    // entrance = pintu masuk lobby
  desk: Record<Exclude<AgentId, 'customer'>, Vec2>;                 // titik duduk tiap agent
  meetingSeats: Vec2[];                                             // 8
  loungeSpots: Vec2[];                                              // ≥ 10 titik berdiri/duduk di ruang istirahat
  pesananDesk: Vec2; lobbySofa: Vec2; handoverSpot: Vec2;
  furniture: Furniture[];
}

export const ROOM_LABELS: Record<RoomId, string> = {
  tech: 'Ruang Teknologi',
  design: 'Studio Desain',
  research: 'Riset dan Mutu',
  management: 'Ruang Manajemen',
  meeting: 'Ruang Rapat',
  lounge: 'Ruang Istirahat',
  lobby: 'Lobby',
};

/*
 * Denah B diperluas (docs/design-ref/Denah.dc.html), 1 sel ≈ 20 px sketsa.
 * x ke kanan, z ke depan (lobby di depan). Batas ruang (x0..x1, z0..z1) adalah sel lantai, inklusif.
 * Dinding hanya di sisi belakang (baris z0-1) dan kiri (kolom x0-1) tiap ruang; sisi kanan dan depan
 * peta terbuka, sesuai spec 4.1.
 */
const WIDTH = 38;
const DEPTH = 25;

const ROOMS: OfficeMap['rooms'] = {
  tech:       { x0: 1,  z0: 1,  x1: 14, z1: 9 },
  design:     { x0: 16, z0: 1,  x1: 25, z1: 9 },
  research:   { x0: 27, z0: 1,  x1: 37, z1: 9 },
  management: { x0: 1,  z0: 11, x1: 10, z1: 18 },
  meeting:    { x0: 12, z0: 11, x1: 22, z1: 18 },
  lounge:     { x0: 24, z0: 11, x1: 37, z1: 18 },
  lobby:      { x0: 1,  z0: 20, x1: 37, z1: 24 },
};

/** Sel pintu (celah dinding), masing-masing pintu dua sel lebarnya. */
const DOOR_CELLS: [number, number][] = [
  [15, 4], [15, 5],   // Teknologi - Desain
  [26, 4], [26, 5],   // Desain - Riset
  [4, 10], [5, 10],   // Teknologi - Manajemen
  [17, 10], [18, 10], // Desain - Rapat
  [30, 10], [31, 10], // Riset - Istirahat
  [11, 14], [11, 15], // Manajemen - Rapat
  [23, 14], [23, 15], // Rapat - Istirahat
  [4, 19], [5, 19],   // Manajemen - Lobby
  [16, 19], [17, 19], // Rapat - Lobby
  [29, 19], [30, 19], // Istirahat - Lobby
];

const f = (kind: string, room: RoomId, x: number, z: number, w: number, d: number): Furniture => ({ kind, room, x, z, w, d });

const FURNITURE: Furniture[] = [
  // Ruang Teknologi: 4 meja
  f('desk', 'tech', 2, 2, 3, 1), f('desk', 'tech', 9, 2, 3, 1),
  f('desk', 'tech', 2, 6, 3, 1), f('desk', 'tech', 9, 6, 3, 1),
  // Studio Desain: 2 meja dan papan inspirasi
  f('desk', 'design', 17, 2, 3, 1), f('desk', 'design', 22, 2, 3, 1),
  f('moodboard', 'design', 18, 7, 6, 1),
  // Riset dan Mutu: 2 meja dan rak buku
  f('desk', 'research', 28, 2, 3, 1), f('desk', 'research', 33, 2, 3, 1),
  f('bookshelf', 'research', 28, 7, 8, 1),
  // Ruang Manajemen: meja CEO, meja Maya, tanaman
  f('desk', 'management', 2, 13, 3, 1), f('desk', 'management', 7, 13, 3, 1),
  f('plant', 'management', 9, 17, 1, 1),
  // Ruang Rapat: meja besar dan papan tulis
  f('meetingTable', 'meeting', 14, 13, 7, 3),
  f('whiteboard', 'meeting', 12, 11, 4, 1),
  // Ruang Istirahat: sofa, meja kopi, meja bundar, konter pantry, tanaman
  f('sofa', 'lounge', 25, 14, 5, 1),
  f('coffeeTable', 'lounge', 26, 16, 2, 1),
  f('roundTable', 'lounge', 33, 15, 3, 2),
  f('pantryCounter', 'lounge', 32, 11, 6, 1),
  f('plant', 'lounge', 37, 18, 1, 1),
  // Lobby: meja PESANAN, sofa tunggu, tanaman
  f('orderDesk', 'lobby', 4, 21, 6, 1),
  f('sofa', 'lobby', 26, 23, 5, 1),
  f('plant', 'lobby', 33, 23, 1, 1),
];

const c = (x: number, z: number): Vec2 => ({ x: x + 0.5, z: z + 0.5 });

function buildBlocked(): boolean[][] {
  const blocked = Array.from({ length: DEPTH }, () => Array<boolean>(WIDTH).fill(false));
  for (const r of Object.values(ROOMS)) {
    for (let x = r.x0 - 1; x <= r.x1; x++) blocked[r.z0 - 1][x] = true; // dinding belakang
    for (let z = r.z0 - 1; z <= r.z1; z++) blocked[z][r.x0 - 1] = true; // dinding kiri
  }
  for (const [x, z] of DOOR_CELLS) blocked[z][x] = false;
  for (const fu of FURNITURE) {
    for (let z = fu.z; z < fu.z + fu.d; z++) for (let x = fu.x; x < fu.x + fu.w; x++) blocked[z][x] = true;
  }
  return blocked;
}

export const OFFICE: OfficeMap = {
  width: WIDTH,
  depth: DEPTH,
  blocked: buildBlocked(),
  rooms: ROOMS,
  doors: DOOR_CELLS.map(([x, z]) => c(x, z)),
  entrance: c(19, 24),
  // titik duduk: sel di depan bagian tengah meja
  desk: {
    alex: c(3, 3), rina: c(10, 3), bima: c(3, 7), raka: c(10, 7),
    sarah: c(18, 3), laras: c(23, 3),
    michael: c(29, 3), david: c(34, 3),
    ceo: c(3, 14), maya: c(8, 14),
  },
  meetingSeats: [
    c(15, 12), c(16, 12), c(18, 12), c(19, 12),
    c(15, 16), c(16, 16), c(18, 16), c(19, 16),
  ],
  loungeSpots: [
    c(25, 15), c(26, 15), c(27, 15), c(28, 15), c(29, 15), // depan sofa
    c(32, 15), c(32, 16), c(36, 15), c(36, 16), c(34, 17), // sekeliling meja bundar
    c(33, 12), c(35, 12),                                   // depan konter pantry
  ],
  pesananDesk: c(6, 22),
  lobbySofa: c(28, 22),
  handoverSpot: c(19, 22),
  furniture: FURNITURE,
};

/** Ruang yang memuat titik p, atau null jika di dinding, pintu, atau di luar peta. */
export function roomAt(map: OfficeMap, p: Vec2): RoomId | null {
  const x = Math.floor(p.x);
  const z = Math.floor(p.z);
  for (const [id, r] of Object.entries(map.rooms) as [RoomId, OfficeMap['rooms'][RoomId]][]) {
    if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return id;
  }
  return null;
}
