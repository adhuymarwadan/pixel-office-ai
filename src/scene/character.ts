import * as THREE from 'three';
import type { AgentDef } from '../sim/roster';
import type { AgentId } from '../sim/types';
import { box } from './office3d';
import type { Pose } from './pose';

/*
 * Karakter dari kotak (dasar: makeChar di docs/design-ref/spike3d.html), menghadap +z.
 * Kepala besar, garis tepi gelap, satu badan dasar. Pembeda: warna baju, rambut/topi, benda khas.
 */

const SKIN = 0xf1c9a5;

interface Style {
  pants: number;
  hair: number | null;               // null = tertutup topi/kupluk
  head?: (head: THREE.Group) => void; // aksesori kepala
  chest?: (g: THREE.Group) => void;   // hiasan di baju
  prop: (hand: THREE.Group) => void;  // benda khas, digenggam tangan
}

const STYLE: Record<AgentId, Style> = {
  ceo: {
    pants: 0x1e2740, hair: 0x2b2b2b,
    chest: (g) => { box(g, 0.08, 0.36, 0.02, 0xd4a017, 0, 0.8, 0.17, { edge: false }); },              // dasi emas
    prop: (h) => { box(h, 0.08, 0.36, 0.28, 0x8a5a2b, 0, -0.6, 0.12); },                                // map
  },
  maya: {
    pants: 0x374151, hair: 0x6b3e26,
    chest: (g) => { box(g, 0.12, 0.14, 0.02, 0xffffff, -0.13, 0.86, 0.17); },                           // kartu pegawai
    prop: (h) => { box(h, 0.04, 0.4, 0.3, 0x9a6a3a, 0, -0.62, 0.14); box(h, 0.05, 0.3, 0.24, 0xffffff, 0.01, -0.64, 0.14, { edge: false }); }, // papan jepit
  },
  alex: {
    pants: 0x374151, hair: 0x2b2b2b,
    head: (hd) => { box(hd, 0.62, 0.06, 0.1, 0x222222, 0, 0.52, 0); box(hd, 0.1, 0.2, 0.2, 0x1e40af, -0.31, 0.28, 0); box(hd, 0.1, 0.2, 0.2, 0x1e40af, 0.31, 0.28, 0); }, // headset
    prop: (h) => { box(h, 0.06, 0.3, 0.42, 0x9ca3af, 0, -0.6, 0.1); },                                   // laptop tertutup
  },
  rina: {
    pants: 0x1f2937, hair: 0x1f1f1f,
    head: (hd) => { box(hd, 0.06, 0.4, 0.46, 0x1f1f1f, -0.29, 0.2, -0.02); box(hd, 0.06, 0.4, 0.46, 0x1f1f1f, 0.29, 0.2, -0.02); }, // rambut panjang
    chest: (g) => { box(g, 0.14, 0.12, 0.02, 0x111111, -0.1, 0.86, 0.17); box(g, 0.06, 0.03, 0.01, 0x4ade80, -0.11, 0.86, 0.185, { edge: false }); }, // logo terminal
    prop: (h) => { box(h, 0.2, 0.32, 0.26, 0x334155, 0, -0.66, 0.08); box(h, 0.03, 0.03, 0.01, 0x4ade80, 0.06, -0.58, 0.215, { edge: false }); }, // server kecil
  },
  bima: {
    pants: 0x374151, hair: 0x222222,
    head: (hd) => { for (const [x, h] of [[-0.15, 0.14], [0, 0.2], [0.15, 0.14]]) box(hd, 0.1, h, 0.1, 0x222222, x, 0.55 + h / 2, 0.05); }, // rambut jabrik
    prop: (h) => { box(h, 0.03, 0.16, 0.09, 0x111111, 0, -0.6, 0.09); },                                // ponsel
  },
  raka: {
    pants: 0x1f2937, hair: null,
    head: (hd) => { box(hd, 0.58, 0.26, 0.56, 0x7f1d1d, 0, 0.43, 0); box(hd, 0.6, 0.07, 0.58, 0x991b1b, 0, 0.33, 0); }, // kupluk
    prop: (h) => { box(h, 0.05, 0.36, 0.06, 0x9ca3af, 0, -0.72, 0.06); box(h, 0.05, 0.08, 0.16, 0x9ca3af, 0, -0.9, 0.06); }, // kunci inggris
  },
  sarah: {
    pants: 0x4b5563, hair: 0x3a2a1a,
    head: (hd) => { box(hd, 0.6, 0.1, 0.56, 0xe85d9a, 0.04, 0.58, 0); box(hd, 0.08, 0.06, 0.08, 0xe85d9a, 0.04, 0.66, 0, { edge: false }); }, // beret
    prop: (h) => { box(h, 0.03, 0.34, 0.26, 0x222222, 0, -0.62, 0.12); box(h, 0.035, 0.28, 0.2, 0xbfe0f0, 0.002, -0.62, 0.12, { edge: false }); }, // tablet
  },
  laras: {
    pants: 0x5b4636, hair: 0x6b3e26,
    chest: (g) => {
      for (const [x, y, c] of [[-0.12, 0.9, 0xe85d9a], [0.1, 0.72, 0x3b82f6], [0.14, 0.92, 0x16a34a]] as const) box(g, 0.07, 0.06, 0.01, c, x, y, 0.17, { edge: false });
    }, // cipratan cat
    prop: (h) => { box(h, 0.04, 0.32, 0.04, 0x8a5a2b, 0, -0.68, 0.08); box(h, 0.06, 0.08, 0.06, 0xef4444, 0, -0.88, 0.08); }, // kuas
  },
  michael: {
    pants: 0x334155, hair: 0x5b4636,
    head: (hd) => {
      box(hd, 0.16, 0.12, 0.02, 0xdbeafe, -0.12, 0.27, 0.27); box(hd, 0.16, 0.12, 0.02, 0xdbeafe, 0.12, 0.27, 0.27);
      box(hd, 0.08, 0.03, 0.02, 0x222222, 0, 0.29, 0.27, { edge: false });
    }, // kacamata
    prop: (h) => { box(h, 0.06, 0.3, 0.24, 0x1f7a5a, 0, -0.62, 0.12); },                                // buku catatan
  },
  david: {
    pants: 0x374151, hair: null,
    head: (hd) => { box(hd, 0.58, 0.18, 0.56, 0x8b5cf6, 0, 0.5, 0); box(hd, 0.5, 0.05, 0.22, 0x6d28d9, 0, 0.42, 0.34); }, // topi ungu
    chest: (g) => { box(g, 0.05, 0.1, 0.01, 0x4ade80, -0.04, 0.8, 0.17, { edge: false }); box(g, 0.05, 0.2, 0.01, 0x4ade80, 0.04, 0.84, 0.17, { edge: false }); }, // tanda centang
    prop: (h) => { box(h, 0.04, 0.22, 0.04, 0x5b4636, 0, -0.66, 0.08); box(h, 0.04, 0.18, 0.18, 0xbfe0f0, 0, -0.84, 0.08); }, // kaca pembesar
  },
  customer: {
    pants: 0x6b7280, hair: 0x4b5563,
    prop: (h) => { box(h, 0.14, 0.32, 0.44, 0x5b4636, 0, -0.78, 0); box(h, 0.04, 0.06, 0.18, 0x222222, 0, -0.6, 0); }, // koper
  },
};

export function buildCharacter(def: AgentDef): THREE.Group {
  const st = STYLE[def.id];
  const g = new THREE.Group();
  g.name = def.id;
  g.userData.agent = def.id;

  const limb = (name: string, x: number, y: number) => {
    const p = new THREE.Group();
    p.name = name;
    p.position.set(x, y, 0);
    g.add(p);
    return p;
  };
  for (const [name, x] of [['legL', -0.14], ['legR', 0.14]] as const) {
    const leg = limb(name, x, 0.5);
    box(leg, 0.2, 0.5, 0.22, st.pants, 0, -0.25, 0);
    box(leg, 0.22, 0.1, 0.28, 0x222222, 0, -0.45, 0.03);
  }
  const arms: THREE.Group[] = [];
  for (const [name, x] of [['armL', -0.37], ['armR', 0.37]] as const) {
    const arm = limb(name, x, 1.0);
    box(arm, 0.14, 0.55, 0.16, def.shirt, 0, -0.275, 0);
    box(arm, 0.12, 0.1, 0.14, SKIN, 0, -0.58, 0);
    arms.push(arm);
  }

  const body = box(g, 0.52, 0.55, 0.32, def.shirt, 0, 0.78, 0);
  body.name = 'body';
  st.chest?.(g);

  const head = limb('head', 0, 1.05);
  box(head, 0.52, 0.5, 0.5, SKIN, 0, 0.25, 0);
  box(head, 0.07, 0.12, 0.02, 0x222222, -0.12, 0.27, 0.26, { edge: false });
  box(head, 0.07, 0.12, 0.02, 0x222222, 0.12, 0.27, 0.26, { edge: false });
  box(head, 0.12, 0.04, 0.02, 0xb5654a, 0, 0.1, 0.26, { edge: false });
  if (st.hair !== null) {
    box(head, 0.56, 0.16, 0.54, st.hair, 0, 0.47, 0);
    box(head, 0.56, 0.36, 0.12, st.hair, 0, 0.27, -0.22);
  }
  st.head?.(head);

  // benda khas di tangan: kanan untuk alat (kunci, kuas, kaca pembesar, koper), kiri untuk yang dibaca/dipegang
  const prop = new THREE.Group();
  prop.name = 'prop';
  const rightHand = ['raka', 'laras', 'david', 'customer'].includes(def.id);
  (rightHand ? arms[1] : arms[0]).add(prop);
  st.prop(prop);
  return g;
}

/** Terapkan pose ke karakter buatan buildCharacter. */
export function applyPose(g: THREE.Group, p: Pose): void {
  g.getObjectByName('armL')!.rotation.x = -p.armL;
  g.getObjectByName('armR')!.rotation.x = -p.armR;
  g.getObjectByName('legL')!.rotation.x = -p.legL;
  g.getObjectByName('legR')!.rotation.x = -p.legR;
  g.getObjectByName('head')!.rotation.x = p.headTilt;
  g.position.y = p.bob;
}
