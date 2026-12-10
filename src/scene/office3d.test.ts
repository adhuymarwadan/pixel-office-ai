import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { OFFICE } from '../sim/map';
import { buildOffice } from './office3d';

const group = buildOffice(OFFICE);
const tagged: THREE.Object3D[] = [];
group.traverse((o) => { if (o.userData.kind) tagged.push(o); });

describe('buildOffice', () => {
  it('membuat satu objek untuk tiap perabot, per jenis', () => {
    const kinds = new Set(OFFICE.furniture.map((f) => f.kind));
    for (const kind of kinds) {
      const want = OFFICE.furniture.filter((f) => f.kind === kind).length;
      expect(tagged.filter((o) => o.userData.kind === kind).length, kind).toBe(want);
    }
  });

  it('tiap perabot mencatat ruangnya', () => {
    for (const f of OFFICE.furniture) {
      const o = tagged.find((t) => t.userData.kind === f.kind && t.userData.x === f.x && t.userData.z === f.z);
      expect(o?.userData.room).toBe(f.room);
    }
  });

  it('dinding hanya di sisi belakang atau kiri', () => {
    const walls = tagged.filter((o) => o.userData.kind === 'wall');
    expect(walls.length).toBeGreaterThan(0);
    for (const w of walls) expect(['back', 'left']).toContain(w.userData.side);
  });

  it('pintu tidak tertutup dinding', () => {
    group.updateMatrixWorld(true);
    const boxes = tagged.filter((o) => o.userData.kind === 'wall').map((w) => new THREE.Box3().setFromObject(w));
    for (const d of OFFICE.doors) {
      const p = new THREE.Vector3(d.x, 0.5, d.z);
      expect(boxes.some((b) => b.containsPoint(p))).toBe(false);
    }
  });

  it('setiap sel dinding di denah tertutup dinding', () => {
    group.updateMatrixWorld(true);
    const boxes = tagged.filter((o) => o.userData.kind === 'wall').map((w) => new THREE.Box3().setFromObject(w));
    const furn = (x: number, z: number) => OFFICE.furniture.some((f) => x >= f.x && x < f.x + f.w && z >= f.z && z < f.z + f.d);
    for (let z = 0; z < OFFICE.depth; z++) for (let x = 0; x < OFFICE.width; x++) {
      if (!OFFICE.blocked[z][x] || furn(x, z)) continue;
      expect(boxes.some((b) => b.containsPoint(new THREE.Vector3(x + 0.5, 0.5, z + 0.5))), `sel ${x},${z}`).toBe(true);
    }
  });
});

describe('disposeTree', () => {
  it('membuang geometri, material, dan tekstur', async () => {
    const { disposeTree } = await import('./office3d');
    const g = buildOffice(OFFICE);
    const all = new Set<THREE.EventDispatcher<{ dispose: object }>>();
    let textures = 0;
    g.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) all.add(mesh.geometry);
      const m = mesh.material;
      for (const mt of Array.isArray(m) ? m : m ? [m] : []) {
        all.add(mt);
        for (const v of Object.values(mt)) if (v instanceof THREE.Texture) { all.add(v); textures++; }
      }
    });
    expect(textures).toBeGreaterThan(0);
    const gone = new Set<unknown>();
    for (const d of all) d.addEventListener('dispose', () => gone.add(d));
    disposeTree(g);
    expect(gone.size).toBe(all.size);
  });
});
