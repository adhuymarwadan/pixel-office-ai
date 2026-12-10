import type { AgentId, RoomId } from './types';

/** Data karakter. shirt = warna baju (hex), prop = kunci benda khas peran. */
export interface AgentDef { id: AgentId; name: string; title: string; room: RoomId; shirt: number; prop: string }

// Warna mengikuti docs/design-ref/Karakter.dc.html dan Denah.dc.html. Urutan mengikuti spec 4.2.
export const ROSTER: AgentDef[] = [
  { id: 'ceo',      name: 'CEO',      title: 'CEO',                   room: 'management', shirt: 0x2f3a5a, prop: 'folder' },     // navy, dasi emas, map
  { id: 'maya',     name: 'Maya',     title: 'HRD',                   room: 'management', shirt: 0xf97316, prop: 'clipboard' },  // oranye, kartu pegawai, papan jepit
  { id: 'alex',     name: 'Alex',     title: 'Frontend',              room: 'tech',       shirt: 0x3b82f6, prop: 'laptop' },     // biru, headset, laptop
  { id: 'rina',     name: 'Rina',     title: 'Backend',               room: 'tech',       shirt: 0x475569, prop: 'server' },     // abu gelap, logo terminal, server kecil
  { id: 'bima',     name: 'Bima',     title: 'Mobile (APK)',          room: 'tech',       shirt: 0x14b8a6, prop: 'phone' },      // teal, rambut jabrik, ponsel
  { id: 'raka',     name: 'Raka',     title: 'DevOps',                room: 'tech',       shirt: 0xdc2626, prop: 'wrench' },     // merah, kupluk, kunci inggris
  { id: 'sarah',    name: 'Sarah',    title: 'UI/UX Designer',        room: 'design',     shirt: 0xe85d9a, prop: 'tablet' },     // pink, beret, tablet gambar
  { id: 'laras',    name: 'Laras',    title: 'Graphic Designer',      room: 'design',     shirt: 0xfacc15, prop: 'brush' },      // kuning, cipratan cat, kuas
  { id: 'michael',  name: 'Michael',  title: 'Researcher dan analis', room: 'research',   shirt: 0x2fa37a, prop: 'notebook' },   // hijau, kacamata, buku catatan
  { id: 'david',    name: 'David',    title: 'QA Tester',             room: 'research',   shirt: 0x8b5cf6, prop: 'magnifier' },  // ungu, topi, centang, kaca pembesar
  { id: 'customer', name: 'Customer', title: 'Pemesan (tamu)',        room: 'lobby',      shirt: 0x9ca3af, prop: 'suitcase' },   // abu-abu, koper
];
