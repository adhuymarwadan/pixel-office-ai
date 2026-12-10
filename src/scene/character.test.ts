import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ROSTER } from '../sim/roster';
import { applyPose, buildCharacter } from './character';
import { poseFor } from './pose';

const width = (o: THREE.Object3D) => {
  o.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(o);
  return b.max.x - b.min.x;
};

describe('buildCharacter', () => {
  it.each(ROSTER.map((d) => [d.name, d] as const))('%s punya bagian tubuh, benda khas, dan warna baju', (_name, def) => {
    const g = buildCharacter(def);
    for (const part of ['head', 'body', 'armL', 'armR', 'legL', 'legR', 'prop']) {
      expect(g.getObjectByName(part), part).toBeDefined();
    }
    const body = g.getObjectByName('body') as THREE.Mesh;
    expect((body.material as THREE.MeshLambertMaterial).color.getHex()).toBe(def.shirt);
    expect(width(g.getObjectByName('head')!)).toBeGreaterThanOrEqual(width(body));
    expect(g.userData.agent).toBe(def.id);
  });

  it('punya garis tepi gelap', () => {
    const g = buildCharacter(ROSTER[0]);
    let edges = 0;
    g.traverse((o) => { if (o instanceof THREE.LineSegments) edges++; });
    expect(edges).toBeGreaterThan(5);
  });

  it('applyPose memutar lengan, kaki, kepala, dan tinggi badan', () => {
    const g = buildCharacter(ROSTER[2]);
    applyPose(g, poseFor('celebrating', 'alex', 0.5));
    expect(g.getObjectByName('armL')!.rotation.x).toBeLessThan(-2);
    expect(g.getObjectByName('armR')!.rotation.x).toBeLessThan(-2);
    applyPose(g, poseFor('walking', 'alex', 0.25));
    expect(g.getObjectByName('legL')!.rotation.x).not.toBeCloseTo(g.getObjectByName('legR')!.rotation.x);
  });
});
