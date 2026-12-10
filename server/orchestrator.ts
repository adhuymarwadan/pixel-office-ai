import type { PlanStep } from '../src/sim/types';
import type { Message } from './ai/client';
import { parsePlan } from './ai/plan';
import { ceoMessages } from './ai/prompts';
import type { AiQueue } from './ai/queue';
import type { AiConfig } from './config';
import type { Office } from './office';

const PLAN_FAILED = 'Maaf, saya gagal menyusun rencana. Coba tulis ulang permintaannya.';

interface Plan { reply: string; title: string; steps: PlanStep[] }

/** Menghubungkan chat pemilik dengan AI: CEO menyusun rencana, lalu pesanan berjalan di kantor. */
export class Orchestrator {
  /** Teks permintaan asli per pesanan, dipakai agent spesialis (Task 6). */
  protected readonly orderText = new Map<string, string>();

  constructor(
    protected readonly office: Office,
    protected readonly queue: Pick<AiQueue, 'run'>,
    protected readonly cfg: AiConfig,
  ) {}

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
    if (this.office.acceptPlan({ id, title: plan.title || 'Pesanan baru', steps: plan.steps }, { gated: true })) {
      this.orderText.set(id, text);
    } else {
      const now = this.office.canAcceptOrder();
      this.office.addChat('ceo', `Pesanan belum bisa dimulai: ${now.ok ? 'kantor sedang sibuk' : now.reason}. Kirim lagi nanti, ya.`);
    }
  }

  /** Rencana yang sah, atau teks permintaan maaf untuk pemilik. */
  private async makePlan(text: string): Promise<Plan | string> {
    const messages: Message[] = ceoMessages(text);
    try {
      const first = await this.queue.run({ priority: 'order', model: this.cfg.models.ceo, messages, maxTokens: 1200 });
      const p1 = parsePlan(first.text);
      if (p1.ok) return p1;
      const retry: Message[] = [
        ...messages,
        { role: 'assistant', content: first.text.slice(0, 2000) },
        { role: 'user', content: `Jawaban tadi ditolak: ${p1.reason}. Balas lagi HANYA dengan satu objek JSON sesuai format.` },
      ];
      const second = await this.queue.run({ priority: 'order', model: this.cfg.models.ceo, messages: retry, maxTokens: 1200 });
      const p2 = parsePlan(second.text);
      return p2.ok ? p2 : PLAN_FAILED;
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      return `Maaf, saya gagal menyusun rencana (${why.slice(0, 120)}).`;
    }
  }
}
