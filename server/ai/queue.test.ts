import { describe, expect, it, vi } from 'vitest';
import { loadConfig, type AiConfig } from '../config';
import { AiError } from './client';
import { AiQueue } from './queue';

type Done = { text: string; usage: { in: number; out: number }; costUsd: number | null };
const ok = (text: string): Done => ({ text, usage: { in: 1, out: 1 }, costUsd: 0 });

function ledger(stopped = false) {
  return { add: vi.fn(), state: () => ({ spentUsd: 0, todayUsd: 0, budgetUsd: 3.5, stopped }) };
}

function setup(over: Partial<AiConfig> = {}, stopped = false) {
  const cfg = { ...loadConfig({ AI_API_KEY: 'k' }), ...over };
  let t = 0;
  const sleeps: number[] = [];
  const deps = {
    complete: vi.fn(async (_c: AiConfig, req: { model: string; messages: { content: string }[] }): Promise<Done> => ok(`${req.model}:${req.messages[0]?.content}`)),
    now: () => t,
    sleep: vi.fn(async (ms: number) => { sleeps.push(ms); t += ms; }),
    log: () => {},
  };
  const led = ledger(stopped);
  const q = new AiQueue(cfg, led as never, deps);
  return { q, deps, led, sleeps, advance: (ms: number) => { t += ms; } };
}

const job = (content: string, priority: 'order' | 'chat' = 'order') => ({ priority, model: 'm', messages: [{ role: 'user' as const, content }], maxTokens: 10 });

describe('AiQueue', () => {
  it('pesanan didahulukan dari obrolan', async () => {
    const { q, deps } = setup();
    let release!: () => void;
    deps.complete.mockImplementationOnce(() => new Promise<Done>((r) => { release = () => r(ok('A')); }));
    const order: string[] = [];
    const a = q.run(job('A', 'chat')).then(() => order.push('A'));
    await Promise.resolve();
    const b = q.run(job('B', 'chat')).then(() => order.push('B'));
    const c = q.run(job('C', 'order')).then(() => order.push('C'));
    expect(q.hasOrderWork()).toBe(true);
    release();
    await Promise.all([a, b, c]);
    expect(order).toEqual(['A', 'C', 'B']);
    expect(q.hasOrderWork()).toBe(false);
  });

  it('paling banyak rpm panggilan dalam 60 detik', async () => {
    const { q, sleeps } = setup({ rpm: 2 });
    await q.run(job('1'));
    await q.run(job('2'));
    await q.run(job('3'));
    expect(sleeps).toEqual([60000]);
  });

  it('mencoba lagi setelah gagal yang bisa diulang', async () => {
    const { q, deps, led } = setup();
    deps.complete.mockRejectedValueOnce(new AiError('sibuk', 503, true));
    expect(await q.run(job('x'))).toEqual({ text: 'm:x' });
    expect(deps.complete).toHaveBeenCalledTimes(2);
    expect(led.add).toHaveBeenCalledTimes(1);
  });

  it('memakai model cadangan setelah semua percobaan gagal', async () => {
    const { q, deps } = setup({ models: { ceo: 'm', specialist: 'm', chat: 'm', fallback: 'cadangan' } });
    deps.complete.mockImplementation(async (_c, req) => {
      if (req.model === 'cadangan') return ok('dari cadangan');
      throw new AiError('sibuk', 503, true);
    });
    expect(await q.run(job('x'))).toEqual({ text: 'dari cadangan' });
    expect(deps.complete).toHaveBeenCalledTimes(4);   // 1 + 2 ulang + 1 cadangan
    expect(deps.complete.mock.calls.at(-1)?.[1].model).toBe('cadangan');
  });

  it('gagal yang tidak bisa diulang langsung ditolak', async () => {
    const { q, deps } = setup();
    deps.complete.mockRejectedValue(new AiError('salah', 400, false));
    await expect(q.run(job('x'))).rejects.toMatchObject({ status: 400 });
    expect(deps.complete).toHaveBeenCalledTimes(1);
  });

  it('ditolak tanpa memanggil model saat batas biaya tercapai', async () => {
    const { q, deps } = setup({}, true);
    await expect(q.run(job('x'))).rejects.toThrow('Batas biaya AI tercapai');
    expect(deps.complete).not.toHaveBeenCalled();
  });

  it('job yang sudah dibatalkan tidak memanggil model', async () => {
    const { q, deps } = setup();
    const ac = new AbortController();
    ac.abort();
    await expect(q.run({ ...job('x'), signal: ac.signal })).rejects.toThrow();
    expect(deps.complete).not.toHaveBeenCalled();
  });

  it('tidak menunggu bila penyedia minta jeda lebih dari 30 detik', async () => {
    const { q, deps, sleeps } = setup();
    deps.complete.mockRejectedValue(new AiError('penuh', 429, true, 350000));
    await expect(q.run(job('x'))).rejects.toMatchObject({ status: 429 });
    expect(deps.complete).toHaveBeenCalledTimes(1);
    expect(sleeps).toEqual([]);
  });

  it('jeda panjang langsung pindah ke model cadangan', async () => {
    const { q, deps } = setup({ models: { ceo: 'm', specialist: 'm', chat: 'm', fallback: 'cadangan' } });
    deps.complete.mockImplementation(async (_c, req) => {
      if (req.model === 'cadangan') return ok('dari cadangan');
      throw new AiError('penuh', 429, true, 350000);
    });
    expect(await q.run(job('x'))).toEqual({ text: 'dari cadangan' });
    expect(deps.complete).toHaveBeenCalledTimes(2);
  });
});
