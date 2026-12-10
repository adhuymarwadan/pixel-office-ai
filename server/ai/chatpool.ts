import { ROSTER } from '../../src/sim/roster';
import type { Phase, StaffId } from '../../src/sim/types';
import type { AiConfig } from '../config';
import { AiError } from './client';
import type { Memory } from './memory';
import { chatLineMessages } from './prompts';
import type { AiQueue } from './queue';

const STOCK = 2;
const MAX_CHARS = 120;
const MAX_TOKENS = 600;   // satu kalimat, tapi model yang berpikir dulu butuh ruang
const STAFF = ROSTER.map((d) => d.id).filter((id): id is StaffId => id !== 'customer');

/** Rapikan jawaban model menjadi satu kalimat bicara. */
export function cleanLine(raw: string): string {
  const first = raw.split('\n').map((l) => l.trim()).find((l) => l !== '') ?? '';
  return first.replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim().slice(0, MAX_CHARS);
}

/** Stok kecil kalimat obrolan buatan AI per staf. Diisi pelan-pelan di belakang, dipakai engine lewat pickLine. */
export class ChatPool {
  private readonly stock = new Map<StaffId, string[]>(STAFF.map((id) => [id, []]));
  private busy = false;
  private pausedUntil = 0;   // penyedia minta jeda: obrolan tidak memanggil model dulu

  constructor(
    private readonly queue: Pick<AiQueue, 'run' | 'hasOrderWork'>,
    private readonly memory: Memory,
    private readonly cfg: AiConfig,
    private readonly clock: () => { minute: number; phase: Phase },
    private readonly now: () => number = Date.now,
  ) {}

  take(agent: StaffId): string | undefined {
    return this.stock.get(agent)?.shift();
  }

  /** Satu panggilan model untuk staf dengan stok paling sedikit; pesanan selalu didahulukan. */
  async refill(): Promise<void> {
    if (this.busy || !this.cfg.chat || !this.cfg.ready || this.now() < this.pausedUntil || this.queue.hasOrderWork()) return;
    const agent = STAFF.reduce((a, b) => (this.stock.get(b)!.length < this.stock.get(a)!.length ? b : a));
    if (this.stock.get(agent)!.length >= STOCK) return;
    this.busy = true;
    try {
      const { minute, phase } = this.clock();
      const r = await this.queue.run({
        priority: 'chat', model: this.cfg.models.chat, maxTokens: MAX_TOKENS,
        messages: chatLineMessages(agent, minute, phase, this.memory.recent(agent)),
      });
      const line = cleanLine(r.text);
      if (line) this.stock.get(agent)!.push(line);
    } catch (e) {
      // obrolan tidak penting: engine memakai kalimat bawaan; hormati jeda dari penyedia
      if (e instanceof AiError && e.retryAfterMs !== null) this.pausedUntil = this.now() + e.retryAfterMs;
    } finally {
      this.busy = false;
    }
  }
}
