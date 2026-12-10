import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { AiConfig } from '../config';

export interface CostState { spentUsd: number; todayUsd: number; budgetUsd: number; stopped: boolean }
interface CostFile { totalUsd: number; days: Record<string, number>; calls: number }

const round = (n: number) => Math.round(n * 1e8) / 1e8;

/** Pencatat biaya AI yang disimpan antar jalan, dengan batas total dan batas harian. */
export class CostLedger {
  private data: CostFile = { totalUsd: 0, days: {}, calls: 0 };
  private readonly listeners = new Set<(s: CostState) => void>();

  constructor(
    private readonly file: string,
    private readonly cfg: Pick<AiConfig, 'budgetUsd' | 'dailyBudgetUsd' | 'pricePerMTok'>,
    private readonly today: () => string = () => new Date().toISOString().slice(0, 10),
  ) {
    if (existsSync(file)) {
      try {
        const d = JSON.parse(readFileSync(file, 'utf8')) as Partial<CostFile>;
        this.data = { totalUsd: Number(d.totalUsd) || 0, days: d.days ?? {}, calls: Number(d.calls) || 0 };
      } catch { /* file rusak: mulai dari nol, tidak menghentikan server */ }
    }
  }

  add(usage: { in: number; out: number }, costUsd: number | null): void {
    const cost = costUsd ?? (usage.in * this.cfg.pricePerMTok.in + usage.out * this.cfg.pricePerMTok.out) / 1e6;
    const day = this.today();
    this.data.totalUsd = round(this.data.totalUsd + cost);
    this.data.days[day] = round((this.data.days[day] ?? 0) + cost);
    this.data.calls++;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify(this.data, null, 2));
    const s = this.state();
    for (const fn of [...this.listeners]) fn(s);
  }

  state(): CostState {
    const todayUsd = this.data.days[this.today()] ?? 0;
    const stopped = this.data.totalUsd >= this.cfg.budgetUsd || todayUsd >= this.cfg.dailyBudgetUsd;
    return { spentUsd: this.data.totalUsd, todayUsd, budgetUsd: this.cfg.budgetUsd, stopped };
  }

  onChange(fn: (s: CostState) => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }
}
