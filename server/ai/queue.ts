import type { AiConfig } from '../config';
import { AiError, complete, type CompleteRequest, type CompleteResult, type Message } from './client';
import type { CostLedger } from './costs';

export interface AiJob {
  priority: 'order' | 'chat';
  model: string;
  messages: Message[];
  maxTokens: number;
  onDelta?: (t: string) => void;
  signal?: AbortSignal;
}

interface Deps {
  complete: (cfg: AiConfig, req: CompleteRequest) => Promise<CompleteResult>;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  log: (line: string) => void;
}

interface Pending { job: AiJob; resolve: (r: { text: string }) => void; reject: (e: unknown) => void }

const WINDOW_MS = 60_000;
const MAX_RETRY_WAIT_MS = 30_000;   // penyedia minta jeda lebih lama: jangan biarkan pemilik menunggu diam
const defaultDeps: Deps = {
  complete: (cfg, req) => complete(cfg, req),
  now: Date.now,
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  log: (line) => console.log(line),
};

/** Satu antrean untuk semua panggilan model: satu per satu, pesanan didahulukan, batas per menit, ulang, cadangan. */
export class AiQueue {
  private readonly waiting: Pending[] = [];
  private readonly starts: number[] = [];
  private busy = false;
  private current: AiJob | null = null;
  private readonly deps: Deps;

  constructor(private readonly cfg: AiConfig, private readonly ledger: Pick<CostLedger, 'add' | 'state'>, deps: Partial<Deps> = {}) {
    this.deps = { ...defaultDeps, ...deps };
  }

  run(job: AiJob): Promise<{ text: string }> {
    return new Promise((resolve, reject) => {
      this.waiting.push({ job, resolve, reject });
      void this.pump();
    });
  }

  /** Ada pekerjaan pesanan yang sedang berjalan atau menunggu. */
  hasOrderWork(): boolean {
    return this.current?.priority === 'order' || this.waiting.some((p) => p.job.priority === 'order');
  }

  private async pump(): Promise<void> {
    if (this.busy) return;
    const i = this.waiting.findIndex((p) => p.job.priority === 'order');
    const next = this.waiting.splice(i >= 0 ? i : 0, 1)[0];
    if (!next) return;
    this.busy = true;
    this.current = next.job;
    try {
      next.resolve(await this.execute(next.job));
    } catch (e) {
      next.reject(e);
    } finally {
      this.busy = false;
      this.current = null;
      void this.pump();
    }
  }

  private async execute(job: AiJob): Promise<{ text: string }> {
    let last: unknown = null;
    for (let attempt = 0; attempt <= this.cfg.maxRetries; attempt++) {
      try {
        return await this.attempt(job, job.model);
      } catch (e) {
        last = e;
        this.deps.log(`[AI] gagal ${job.model} ${job.priority}: ${e instanceof Error ? e.message : String(e)}`);
        if (!this.retryable(e) || job.signal?.aborted) throw e;
        const wait = e instanceof AiError && e.retryAfterMs !== null ? e.retryAfterMs : 2000 * (attempt + 1);
        if (wait > MAX_RETRY_WAIT_MS) break;
        if (attempt < this.cfg.maxRetries) await this.deps.sleep(wait);
      }
    }
    if (this.cfg.models.fallback) return this.attempt(job, this.cfg.models.fallback);
    throw last;
  }

  private async attempt(job: AiJob, model: string): Promise<{ text: string }> {
    if (job.signal?.aborted) throw new AiError('Dibatalkan', 0, false);
    if (this.ledger.state().stopped) throw new AiError('Batas biaya AI tercapai', 0, false);
    await this.waitForSlot();
    const ac = new AbortController();
    const onAbort = () => ac.abort();
    job.signal?.addEventListener('abort', onAbort, { once: true });
    const timer = setTimeout(() => ac.abort(), this.cfg.timeoutMs);
    const started = this.deps.now();
    try {
      const r = await this.deps.complete(this.cfg, { model, messages: job.messages, maxTokens: job.maxTokens, signal: ac.signal, onDelta: job.onDelta });
      this.ledger.add(r.usage, r.costUsd);
      const cost = r.costUsd === null ? 'dihitung dari harga' : `$${r.costUsd.toFixed(6)}`;
      this.deps.log(`[AI] ${new Date(started).toISOString()} ${model} ${job.priority} masuk ${r.usage.in} keluar ${r.usage.out} token, biaya ${cost}`);
      return { text: r.text };
    } catch (e) {
      if (job.signal?.aborted) throw new AiError('Dibatalkan', 0, false);
      if (ac.signal.aborted) throw new AiError('Waktu tunggu model habis', 0, true);
      throw e;
    } finally {
      clearTimeout(timer);
      job.signal?.removeEventListener('abort', onAbort);
    }
  }

  private async waitForSlot(): Promise<void> {
    for (;;) {
      const now = this.deps.now();
      while (this.starts.length > 0 && this.starts[0] <= now - WINDOW_MS) this.starts.shift();
      if (this.starts.length < this.cfg.rpm) { this.starts.push(now); return; }
      await this.deps.sleep(this.starts[0] + WINDOW_MS - now);
    }
  }

  private retryable(e: unknown): boolean {
    return e instanceof AiError ? e.retryable : true;   // galat jaringan biasa boleh dicoba lagi
  }
}
