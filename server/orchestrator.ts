import type { Attachment, PlanStep, SimEvent, SpecialistId } from '../src/sim/types';
import type { Message } from './ai/client';
import { parsePlan } from './ai/plan';
import { ceoMessages, specialistMaxTokens, specialistMessages } from './ai/prompts';
import type { AiQueue } from './ai/queue';
import type { AiConfig } from './config';
import type { Office } from './office';
import type { ResultStore } from './results';

const PLAN_FAILED = 'Maaf, saya gagal menyusun rencana. Coba tulis ulang permintaannya.';
const CANCELLED = 'Pesanan dibatalkan karena waktu kantor berubah. Hasil yang sudah jadi tetap tersimpan.';
const CEO_MAX_TOKENS = 3000;   // ruang untuk model yang berpikir dulu sebelum menulis JSON
const FIRST_WORK_STEP = 2;   // langkah 0 penerimaan, 1 rapat; langkah kerja rencana ke-i = stepIndex i + 2

interface Plan { reply: string; title: string; steps: PlanStep[] }
interface Run {
  id: string; title: string; text: string; steps: PlanStep[];
  ac: AbortController; started: Set<number>;
  results: { agent: SpecialistId; text: string }[]; attachments: Attachment[];
}

/** Ringkasan hasil: baris RINGKASAN, atau awal teks tanpa blok kode. */
export function summarize(text: string): string {
  const line = /^\s*\**RINGKASAN:?\**\s*(.+)$/im.exec(text)?.[1].trim();
  const s = line || text.replace(/```[\s\S]*?(```|$)/g, ' ').replace(/\s+/g, ' ').trim();
  return (s.length > 120 ? `${s.slice(0, 119)}…` : s) || 'Tugas selesai.';
}

/** Menghubungkan chat pemilik dengan AI: CEO menyusun rencana, agent spesialis mengerjakan langkahnya. */
export class Orchestrator {
  private run: Run | null = null;

  constructor(
    private readonly office: Office,
    private readonly queue: Pick<AiQueue, 'run'>,
    private readonly cfg: AiConfig,
    private readonly store: ResultStore,
  ) {
    office.subscribe((events) => this.onEvents(events));
  }

  async handleChat(text: string): Promise<void> {
    if (!this.cfg.ready) { this.office.addChat('ceo', `AI belum aktif: ${this.cfg.reason}`); return; }
    const check = this.office.canAcceptOrder();
    if (!check.ok) { this.office.addChat('ceo', check.reason); return; }

    this.office.setPlanning(true);
    let plan: Plan | string;
    try {
      plan = await this.makePlan(text);
    } finally {
      this.office.setPlanning(false);
    }
    if (typeof plan === 'string') { this.office.addChat('ceo', plan); return; }

    this.office.addChat('ceo', plan.reply);
    if (plan.steps.length === 0) return;
    const id = `o${Date.now()}`;
    const title = plan.title || 'Pesanan baru';
    const run: Run = { id, title, text, steps: plan.steps, ac: new AbortController(), started: new Set(), results: [], attachments: [] };
    this.run = run;
    if (!this.office.acceptPlan({ id, title, steps: plan.steps }, { gated: true })) {
      this.run = null;
      const now = this.office.canAcceptOrder();
      this.office.addChat('ceo', `Pesanan belum bisa dimulai: ${now.ok ? 'kantor sedang sibuk' : now.reason}. Kirim lagi nanti, ya.`);
    }
  }

  /** Dipanggil di tengah siaran event kantor: aksi lanjutan ditunda ke microtask agar urutan event tetap rapi. */
  private onEvents(events: SimEvent[]): void {
    const run = this.run;
    if (!run) return;
    for (const e of events) {
      if (e.type === 'order_step_changed' && e.order === run.id && e.paused === null) {
        const k = e.stepIndex;
        if (k >= FIRST_WORK_STEP && k < FIRST_WORK_STEP + run.steps.length && !run.started.has(k)) {
          run.started.add(k);
          queueMicrotask(() => void this.work(run, k));
        }
      } else if (e.type === 'order_finished' && e.order === run.id) {
        this.run = null;
        if (e.cancelled) {
          run.ac.abort();
          queueMicrotask(() => this.office.addChat('ceo', CANCELLED));
        } else {
          queueMicrotask(() => this.office.addChat('ceo', `Ini hasil lengkap untuk "${run.title}".`, run.attachments));
        }
      }
    }
  }

  private async work(run: Run, k: number): Promise<void> {
    const live = () => this.run === run && !run.ac.signal.aborted;
    if (!live()) return;
    const { agent, task } = run.steps[k - FIRST_WORK_STEP];
    this.office.setAiStatus(agent, 'pending', task);
    let streamed = false;
    try {
      const r = await this.queue.run({
        priority: 'order', model: this.cfg.models.specialist, maxTokens: specialistMaxTokens(agent),
        messages: specialistMessages(agent, task, run.text, run.results), signal: run.ac.signal,
        onDelta: () => {
          if (streamed || !live()) return;
          streamed = true;
          this.office.setAiStatus(agent, 'streaming', task);
        },
      });
      if (!live()) return;
      const attachment = this.store.save({ orderId: run.id, stepIndex: k, agent, task, text: r.text });
      run.results.push({ agent, text: r.text });
      run.attachments.push(attachment);
      const summary = summarize(r.text);
      this.office.resultReady({ agent, order: run.id, stepIndex: k, summary, resultId: attachment.resultId });
      this.office.say(agent, summary);
      this.office.addChat(agent, summary, [attachment]);
    } catch (e) {
      if (!live()) return;
      this.office.addChat(agent, `Maaf, saya gagal mengerjakan: ${(e instanceof Error ? e.message : String(e)).slice(0, 160)}`);
    }
    this.office.setAiStatus(agent, null, task);
    this.office.releaseStep(k);
  }

  /** Rencana yang sah, atau teks permintaan maaf untuk pemilik. */
  private async makePlan(text: string): Promise<Plan | string> {
    const messages: Message[] = ceoMessages(text);
    try {
      const first = await this.queue.run({ priority: 'order', model: this.cfg.models.ceo, messages, maxTokens: CEO_MAX_TOKENS });
      const p1 = parsePlan(first.text);
      if (p1.ok) return p1;
      const retry: Message[] = [
        ...messages,
        { role: 'assistant', content: first.text.slice(0, 2000) },
        { role: 'user', content: `Jawaban tadi ditolak: ${p1.reason}. Balas lagi HANYA dengan satu objek JSON sesuai format.` },
      ];
      const second = await this.queue.run({ priority: 'order', model: this.cfg.models.ceo, messages: retry, maxTokens: CEO_MAX_TOKENS });
      const p2 = parsePlan(second.text);
      return p2.ok ? p2 : PLAN_FAILED;
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      return `Maaf, saya gagal menyusun rencana (${why.slice(0, 120)}).`;
    }
  }
}
