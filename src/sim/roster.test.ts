import { describe, expect, it } from 'vitest';
import { CHAT_LINES, WORK_TEXT } from './chat';
import { OFFICE, roomAt } from './map';
import { ROSTER } from './roster';

const AGENTS = ['ceo', 'maya', 'alex', 'rina', 'bima', 'raka', 'sarah', 'laras', 'michael', 'david'] as const;
const byId = (id: string) => ROSTER.find((a) => a.id === id)!;

describe('ROSTER', () => {
  it('berisi 11 karakter dengan urutan spec 4.2', () => {
    expect(ROSTER.map((a) => a.name)).toEqual(['CEO', 'Maya', 'Alex', 'Rina', 'Bima', 'Raka', 'Sarah', 'Laras', 'Michael', 'David', 'Customer']);
    expect(ROSTER.map((a) => a.id)).toEqual([...AGENTS, 'customer']);
  });

  it('memakai jabatan sesuai spec', () => {
    expect(byId('maya').title).toBe('HRD');
    expect(byId('alex').title).toBe('Frontend');
    expect(byId('rina').title).toBe('Backend');
    expect(byId('bima').title).toBe('Mobile (APK)');
    expect(byId('raka').title).toBe('DevOps');
    expect(byId('sarah').title).toBe('UI/UX Designer');
    expect(byId('laras').title).toBe('Graphic Designer');
    expect(byId('michael').title).toBe('Researcher dan analis');
    expect(byId('david').title).toBe('QA Tester');
  });

  it('punya 11 warna baju unik', () => {
    expect(new Set(ROSTER.map((a) => a.shirt)).size).toBe(11);
  });

  it('punya benda khas untuk tiap karakter', () => {
    for (const a of ROSTER) expect(a.prop.length).toBeGreaterThan(0);
  });

  it('ruang tiap agent sama dengan ruang mejanya', () => {
    for (const id of AGENTS) expect(byId(id).room).toBe(roomAt(OFFICE, OFFICE.desk[id]));
    expect(byId('customer').room).toBe('lobby');
  });
});

describe('CHAT_LINES', () => {
  it('tiap agent punya minimal 6 kalimat unik yang tidak kosong', () => {
    for (const id of AGENTS) {
      const lines = CHAT_LINES[id];
      expect(lines.length).toBeGreaterThanOrEqual(6);
      expect(new Set(lines).size).toBe(lines.length);
      for (const l of lines) expect(l.trim().length).toBeGreaterThan(0);
    }
  });
});

describe('WORK_TEXT', () => {
  it('10 teks aktivitas kerja berbeda sesuai spec 4.5', () => {
    const texts = AGENTS.map((id) => WORK_TEXT[id]);
    expect(new Set(texts).size).toBe(10);
    for (const t of texts) expect(t.trim().length).toBeGreaterThan(0);
    expect(WORK_TEXT.alex).toBe('Mengetik kode tampilan');
    expect(WORK_TEXT.david).toContain('Memeriksa layar');
  });
});
