import type { PlanStep, SpecialistId } from '../../src/sim/types';

export type ParsedPlan = { ok: true; reply: string; title: string; steps: PlanStep[] } | { ok: false; reason: string };

const SPECIALISTS = new Set<string>(['alex', 'rina', 'bima', 'raka', 'sarah', 'laras', 'michael', 'david']);
const MAX_STEPS = 6;

function firstJsonObject(raw: string): unknown {
  const text = raw.replace(/```(?:json)?/gi, '');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return undefined;
  try { return JSON.parse(text.slice(start, end + 1)); } catch { return undefined; }
}

/** Periksa jawaban CEO. Rencana berupa daftar berurutan, jadi urutannya tidak mungkin berputar (spec 10.5). */
export function parsePlan(raw: string): ParsedPlan {
  const v = firstJsonObject(raw);
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return { ok: false, reason: 'jawaban bukan objek JSON' };
  const o = v as Record<string, unknown>;
  const reply = typeof o.reply === 'string' ? o.reply.trim() : '';
  if (!reply) return { ok: false, reason: 'reply kosong' };
  const title = (typeof o.title === 'string' ? o.title.trim() : '').slice(0, 60);
  const rawSteps = o.steps === undefined ? [] : o.steps;
  if (!Array.isArray(rawSteps)) return { ok: false, reason: 'steps harus berupa daftar' };
  if (rawSteps.length > MAX_STEPS) return { ok: false, reason: `langkah lebih dari ${MAX_STEPS}` };
  const steps: PlanStep[] = [];
  for (const s of rawSteps) {
    const st = (typeof s === 'object' && s !== null ? s : {}) as Record<string, unknown>;
    if (typeof st.agent !== 'string' || !SPECIALISTS.has(st.agent)) return { ok: false, reason: `agent tidak dikenal: ${String(st.agent)}` };
    const task = typeof st.task === 'string' ? st.task.trim() : '';
    if (!task) return { ok: false, reason: 'ada tugas yang kosong' };
    steps.push({ agent: st.agent as SpecialistId, task: task.slice(0, 200) });
  }
  return { ok: true, reply: reply.slice(0, 400), title, steps };
}
