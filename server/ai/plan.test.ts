import { describe, expect, it } from 'vitest';
import { parsePlan } from './plan';

const valid = {
  reply: 'Siap, tim akan membuat landing page pendidikan.',
  title: 'Landing page pendidikan',
  steps: [{ agent: 'michael', task: 'Menyusun kebutuhan' }, { agent: 'alex', task: 'Membuat HTML' }],
};

describe('parsePlan', () => {
  it('menerima JSON yang sah', () => {
    expect(parsePlan(JSON.stringify(valid))).toEqual({ ok: true, ...valid });
  });

  it('menerima JSON di dalam pagar kode dan teks di sekitarnya', () => {
    expect(parsePlan(`Berikut rencananya:\n\`\`\`json\n${JSON.stringify(valid)}\n\`\`\``)).toMatchObject({ ok: true, title: valid.title });
  });

  it('menerima obrolan tanpa langkah', () => {
    expect(parsePlan('{"reply":"Halo juga!","title":"","steps":[]}')).toEqual({ ok: true, reply: 'Halo juga!', title: '', steps: [] });
  });

  it('menolak agent yang tidak dikenal', () => {
    for (const agent of ['ceo', 'joko']) {
      expect(parsePlan(JSON.stringify({ ...valid, steps: [{ agent, task: 'x' }] })).ok).toBe(false);
    }
  });

  it('menolak lebih dari 6 langkah', () => {
    const steps = Array.from({ length: 7 }, () => ({ agent: 'alex', task: 'x' }));
    expect(parsePlan(JSON.stringify({ ...valid, steps })).ok).toBe(false);
  });

  it('menolak reply kosong, task kosong, dan teks bukan JSON', () => {
    expect(parsePlan(JSON.stringify({ title: 't', steps: [] })).ok).toBe(false);
    expect(parsePlan(JSON.stringify({ ...valid, steps: [{ agent: 'alex', task: '  ' }] })).ok).toBe(false);
    expect(parsePlan('maaf saya tidak bisa').ok).toBe(false);
  });

  it('memotong judul 60 dan tugas 200 karakter', () => {
    const r = parsePlan(JSON.stringify({ ...valid, title: 'J'.repeat(80), steps: [{ agent: 'alex', task: 'T'.repeat(250) }] }));
    expect(r.ok && r.title.length).toBe(60);
    expect(r.ok && r.steps[0].task.length).toBe(200);
  });
});
