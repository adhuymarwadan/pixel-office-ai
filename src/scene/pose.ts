import type { Activity, AgentId, Vec2 } from '../sim/types';

/**
 * Pose karakter. Lengan dan kaki dalam radian: positif = terangkat/berayun ke depan
 * (diterapkan sebagai rotation.x negatif). headTilt positif = menunduk. bob = naik turun badan (satuan sel).
 */
export interface Pose { armL: number; armR: number; legL: number; legR: number; headTilt: number; bob: number }

const SIT = Math.PI / 2;   // kaki lurus ke depan saat duduk
const s = Math.sin;

/** Gerak kerja tiap peran (spec 4.5); semuanya duduk di meja. */
function workPose(agent: AgentId, t: number): Pose {
  const seated = { legL: SIT, legR: SIT, bob: 0 };
  switch (agent) {
    case 'alex': {    // mengetik cepat
      const k = s(t * 14) * 0.12;
      return { ...seated, armL: 1.35 + k, armR: 1.35 - k, headTilt: s(t * 2) * 0.05 };
    }
    case 'rina': {    // mengetik lalu memeriksa log
      const typing = t % 5 < 3;
      const k = typing ? s(t * 10) * 0.1 : 0;
      return { ...seated, armL: typing ? 1.35 + k : 1.1, armR: typing ? 1.35 - k : 1.1, headTilt: typing ? 0.05 : 0.2 + s(t * 1.5) * 0.05 };
    }
    case 'bima':      // mengetik sambil menguji di ponsel
      return { ...seated, armL: 1.35 + s(t * 12) * 0.1, armR: 1.9 + s(t * 3) * 0.08, headTilt: 0.15 };
    case 'raka':      // menyiapkan peluncuran: memutar kunci inggris
      return { ...seated, armL: 1.2, armR: 1.4 + s(t * 4) * 0.45, headTilt: 0.1 };
    case 'sarah':     // menggambar di tablet sambil memiringkan kepala
      return { ...seated, armL: 1.5, armR: 1.3 + s(t * 3) * 0.15, headTilt: 0.12 + s(t * 0.8) * 0.06 };
    case 'laras':     // melukis: sapuan kuas lebar
      return { ...seated, armL: 1.2, armR: 1.6 + s(t * 2.5) * 0.5, headTilt: s(t * 1.2) * 0.08 };
    case 'michael':   // membaca dan mencatat
      return { ...seated, armL: 1.5, armR: 1.45 + s(t * 6) * 0.06, headTilt: 0.25 };
    case 'david': {   // memeriksa layar dengan kaca pembesar lalu mencentang
      const check = t % 4 > 3.3;
      return { ...seated, armL: 1.3, armR: check ? 1.2 + s(t * 20) * 0.2 : 1.7 + s(t * 1.5) * 0.3, headTilt: check ? 0.15 : 0.05 };
    }
    case 'ceo':       // membaca map
      return { ...seated, armL: 1.6, armR: 1.6 + s(t * 0.9) * 0.05, headTilt: 0.18 + s(t * 0.5) * 0.04 };
    case 'maya':      // mencatat di papan jepit
      return { ...seated, armL: 1.5, armR: 1.3 + s(t * 7) * 0.1, headTilt: 0.2 };
    default:
      return { ...seated, armL: 1.35, armR: 1.35, headTilt: 0 };
  }
}

export function poseFor(activity: Activity, agent: AgentId, t: number): Pose {
  switch (activity) {
    case 'walking': {
      const w = s(t * 9);
      return { armL: -w * 0.6, armR: w * 0.6, legL: w * 0.7, legR: -w * 0.7, headTilt: 0, bob: Math.abs(w) * 0.05 };
    }
    case 'working':
      return workPose(agent, t);
    case 'thinking':  // duduk, tangan kanan ke kepala
      return { armL: 1.35, armR: 2.6 + s(t * 3) * 0.1, legL: SIT, legR: SIT, headTilt: 0.05, bob: 0 };
    case 'discussing':  // berdiri berhadapan, tangan bergerak menjelaskan
      return { armL: 0.4 + s(t * 4) * 0.2, armR: 0.9 + s(t * 5) * 0.5, legL: 0, legR: 0, headTilt: s(t * 2) * 0.06, bob: 0 };
    case 'chatting':
      return { armL: -0.05, armR: 0.15 + s(t * 1.5) * 0.1, legL: 0, legR: 0, headTilt: s(t * 2) * 0.05, bob: 0 };
    case 'meeting':   // duduk di kursi rapat, tangan di meja
      return { armL: 1.2, armR: 1.2 + s(t * 2) * 0.05, legL: SIT, legR: SIT, headTilt: 0.05 + s(t * 1.3) * 0.05, bob: 0 };
    case 'waiting':
      return { armL: 0.1, armR: 0.1, legL: 0, legR: 0, headTilt: s(t * 0.7) * 0.05, bob: 0 };
    case 'celebrating': {
      const k = s(t * 8) * 0.2;
      return { armL: 2.8 + k, armR: 2.8 - k, legL: 0, legR: 0, headTilt: -0.1, bob: Math.abs(s(t * 6)) * 0.15 };
    }
    case 'absent':
    default:
      return { armL: 0, armR: 0, legL: 0, legR: 0, headTilt: 0, bob: 0 };
  }
}

/** Aktivitas yang dipakai untuk pose. Rapat hanya duduk di kursi rapat; selain itu (CEO, Maya, customer di ujung meja) berdiri berdiskusi. */
export function shownActivity(activity: Activity, walking: boolean, onMeetingSeat: boolean): Activity {
  if (walking) return 'walking';
  if (activity === 'walking') return 'waiting';
  if (activity === 'meeting' && !onMeetingSeat) return 'discussing';
  return activity;
}

const SOFA_SHIFT = 0.85;   // dari sel di depan sofa lobby ke dudukannya (arah +z)

/** Customer yang menunggu di depan sofa lobby tampil duduk di dudukan sofa; null bila tidak. */
export function sofaSeat(activity: Activity, walking: boolean, pos: Vec2, sofaFront: Vec2): Vec2 | null {
  if (walking || activity !== 'waiting') return null;
  if (Math.abs(pos.x - sofaFront.x) > 0.1 || Math.abs(pos.z - sofaFront.z) > 0.1) return null;
  return { x: pos.x, z: pos.z + SOFA_SHIFT };
}

/** Duduk menunggu di sofa, tangan di pangkuan. */
export function sofaPose(t: number): Pose {
  return { armL: 0.9, armR: 0.9, legL: SIT, legR: SIT, headTilt: s(t * 0.7) * 0.05, bob: 0 };
}
