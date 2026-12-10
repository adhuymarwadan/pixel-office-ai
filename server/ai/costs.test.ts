import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CostLedger } from './costs';

const cfg = { budgetUsd: 3.5, dailyBudgetUsd: 3.5, pricePerMTok: { in: 1, out: 2 } };
const fresh = () => join(mkdtempSync(join(tmpdir(), 'biaya-')), 'data', 'costs.json');

describe('CostLedger', () => {
  it('menyimpan biaya dan membacanya lagi', () => {
    const file = fresh();
    const a = new CostLedger(file, cfg, () => '2026-12-10');
    a.add({ in: 0, out: 0 }, 0.5);
    a.add({ in: 1_000_000, out: 500_000 }, null);   // 1 + 1 = 2 USD dari harga per juta token
    expect(a.state()).toEqual({ spentUsd: 2.5, todayUsd: 2.5, budgetUsd: 3.5, stopped: false });
    const b = new CostLedger(file, cfg, () => '2026-12-10');
    expect(b.state().spentUsd).toBe(2.5);
  });

  it('hari baru mulai dari nol, total tetap', () => {
    const file = fresh();
    new CostLedger(file, cfg, () => '2026-12-10').add({ in: 0, out: 0 }, 1);
    const b = new CostLedger(file, cfg, () => '2026-12-11');
    expect(b.state()).toMatchObject({ spentUsd: 1, todayUsd: 0 });
  });

  it('berhenti saat total mencapai batas, dan memberi tahu pendengar', () => {
    const ledger = new CostLedger(fresh(), cfg, () => '2026-12-10');
    const seen: boolean[] = [];
    ledger.onChange((s) => seen.push(s.stopped));
    ledger.add({ in: 0, out: 0 }, 3.5);
    expect(ledger.state().stopped).toBe(true);
    expect(seen).toEqual([true]);
  });

  it('berhenti saat batas harian tercapai', () => {
    const ledger = new CostLedger(fresh(), { ...cfg, dailyBudgetUsd: 1 }, () => '2026-12-10');
    ledger.add({ in: 0, out: 0 }, 1);
    expect(ledger.state().stopped).toBe(true);
  });
});
