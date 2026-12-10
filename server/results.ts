import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { extractPreview } from '../src/shared/preview';
import { ROSTER } from '../src/sim/roster';
import type { Attachment, SpecialistId } from '../src/sim/types';

const SAFE_ID = /^[a-z0-9-]+$/;
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);   // sama dengan label langkah di engine

/** Hasil kerja agent disimpan sebagai file teks di server/data/results. */
export class ResultStore {
  constructor(private readonly dir: string) {}

  save(r: { orderId: string; stepIndex: number; agent: SpecialistId; task: string; text: string }): Attachment {
    const resultId = `${r.orderId}-${r.stepIndex}-${r.agent}`.toLowerCase();
    mkdirSync(this.dir, { recursive: true });
    writeFileSync(join(this.dir, `${resultId}.md`), r.text);
    const name = ROSTER.find((d) => d.id === r.agent)?.name ?? r.agent;
    return { resultId, title: `${name}: ${cut(r.task, 60)}`, preview: extractPreview(r.text)?.kind ?? null };
  }

  get(id: string): string | null {
    if (!SAFE_ID.test(id)) return null;
    const file = join(this.dir, `${id}.md`);
    return existsSync(file) ? readFileSync(file, 'utf8') : null;
  }
}
