import { describe, expect, it, vi } from 'vitest';
import { SimEngine } from '../src/sim/engine';
import type { SimEvent } from '../src/sim/types';
import type { AiJob } from './ai/queue';
import { loadConfig } from './config';
import { Office } from './office';
import { Orchestrator } from './orchestrator';
import { ResultStore } from './results';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PLAN = JSON.stringify({
  reply: 'Siap! Michael dan Alex akan mengerjakannya.',
  title: 'Landing page pendidikan',
  steps: [{ agent: 'michael', task: 'Menyusun kebutuhan' }, { agent: 'alex', task: 'Membuat HTML' }],
});

function setup(answers: string[], ready = true) {
  const office = new Office(new SimEngine({ rng: mulberry32(3) }));
  office.command({ cmd: 'jump', minute: 540 });
  const events: SimEvent[] = [];
  office.subscribe((e) => events.push(...e));
  const planningSeen: string[] = [];
  const queue = {
    run: vi.fn(async (_job: AiJob) => {
      planningSeen.push(office.canAcceptOrder().ok ? 'tidak' : 'ya');
      return { text: answers.shift() ?? '' };
    }),
  };
  const cfg = loadConfig(ready ? { AI_API_KEY: 'k' } : {});
  return { office, events, queue, planningSeen, orch: new Orchestrator(office, queue, cfg, new ResultStore(join(tmpdir(), 'pixel-office-tidak-dipakai'))) };
}

const ceoChats = (events: SimEvent[]) =>
  events.filter((e): e is Extract<SimEvent, { type: 'chat_message' }> => e.type === 'chat_message' && e.from === 'ceo').map((e) => e.text);

describe('Orchestrator.handleChat', () => {
  it('rencana sah: CEO membalas dan pesanan dimulai', async () => {
    const { events, queue, planningSeen, office, orch } = setup([PLAN]);
    await orch.handleChat('buat landing page pendidikan');
    expect(ceoChats(events)).toEqual(['Siap! Michael dan Alex akan mengerjakannya.']);
    const started = events.find((e) => e.type === 'order_started') as Extract<SimEvent, { type: 'order_started' }>;
    expect(started.steps).toHaveLength(6);
    expect(started.title).toBe('Landing page pendidikan');
    expect(planningSeen).toEqual(['ya']);
    expect(queue.run.mock.calls[0][0]).toMatchObject({ priority: 'order', maxTokens: 1200 });
    expect(office.canAcceptOrder()).toEqual({ ok: false, reason: 'Pesanan lain sedang berjalan' });
  });

  it('jawaban rusak dicoba sekali lagi dengan alasan penolakan', async () => {
    const { events, queue, orch } = setup(['bukan json', PLAN]);
    await orch.handleChat('buat landing page');
    expect(queue.run).toHaveBeenCalledTimes(2);
    const retry = queue.run.mock.calls[1][0].messages;
    expect(retry.length).toBeGreaterThan(queue.run.mock.calls[0][0].messages.length);
    expect(events.some((e) => e.type === 'order_started')).toBe(true);
  });

  it('dua jawaban rusak: CEO minta maaf dan tidak ada pesanan', async () => {
    const { events, office, orch } = setup(['bukan json', '{"reply":""}']);
    await orch.handleChat('buat sesuatu');
    expect(ceoChats(events).at(-1)).toContain('gagal menyusun rencana');
    expect(events.some((e) => e.type === 'order_started')).toBe(false);
    expect(office.canAcceptOrder()).toEqual({ ok: true });
  });

  it('obrolan tanpa langkah: hanya balasan CEO', async () => {
    const { events, orch } = setup(['{"reply":"Halo! Ada yang bisa kami bantu?","title":"","steps":[]}']);
    await orch.handleChat('halo');
    expect(ceoChats(events)).toEqual(['Halo! Ada yang bisa kami bantu?']);
    expect(events.some((e) => e.type === 'order_started')).toBe(false);
  });

  it('AI belum siap: CEO memberi tahu tanpa memanggil model', async () => {
    const { events, queue, orch } = setup([], false);
    await orch.handleChat('halo');
    expect(ceoChats(events)[0]).toBe('AI belum aktif: Kunci API belum diisi di server/.env');
    expect(queue.run).not.toHaveBeenCalled();
  });

  it('pesanan lain berjalan: CEO menyebut alasannya', async () => {
    const { events, queue, orch } = setup([PLAN]);
    await orch.handleChat('pesanan pertama');
    await orch.handleChat('pesanan kedua');
    expect(ceoChats(events).at(-1)).toBe('Pesanan lain sedang berjalan');
    expect(queue.run).toHaveBeenCalledTimes(1);
  });

  it('model gagal total: CEO minta maaf dan perencanaan dilepas', async () => {
    const { events, office, queue, orch } = setup([]);
    queue.run.mockRejectedValue(new Error('jaringan putus'));
    await orch.handleChat('buat poster');
    expect(ceoChats(events).at(-1)).toContain('gagal menyusun rencana');
    expect(office.canAcceptOrder()).toEqual({ ok: true });
  });
});
