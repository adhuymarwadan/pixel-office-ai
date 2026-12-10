import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ResultStore } from './results';

const dirs: string[] = [];
const store = () => { const d = mkdtempSync(join(tmpdir(), 'hasil-')); dirs.push(d); return new ResultStore(join(d, 'results')); };
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

describe('ResultStore', () => {
  it('menyimpan lalu membaca hasil', () => {
    const s = store();
    const text = '```html\n<h1>Hai</h1>\n```\nRINGKASAN: Halaman selesai';
    const a = s.save({ orderId: 'o123', stepIndex: 4, agent: 'alex', task: 'Membuat satu file HTML lengkap untuk landing page pendidikan yang ramah', text });
    expect(a.resultId).toBe('o123-4-alex');
    expect(a.title).toBe('Alex: Membuat satu file HTML lengkap untuk landing page pendidika…');
    expect(a.preview).toBe('html');
    expect(s.get('o123-4-alex')).toBe(text);
  });

  it('teks biasa tanpa pratinjau', () => {
    expect(store().save({ orderId: 'o1', stepIndex: 2, agent: 'michael', task: 'Riset', text: 'Catatan riset' }).preview).toBeNull();
  });

  it('id yang tidak sah atau tidak ada menghasilkan null', () => {
    const s = store();
    expect(s.get('../x')).toBeNull();
    expect(s.get('O1/../../etc')).toBeNull();
    expect(s.get('tidak-ada')).toBeNull();
  });
});
