import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SimEngine } from '../src/sim/engine';
import type { AgentId, SimEvent } from '../src/sim/types';
import type { AiJob } from './ai/queue';
import { loadConfig } from './config';
import { Office } from './office';
import { Orchestrator } from './orchestrator';
import { ResultStore } from './results';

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
  reply: 'Siap!', title: 'Landing page pendidikan',
  steps: [{ agent: 'michael', task: 'Menyusun kebutuhan' }, { agent: 'alex', task: 'Membuat HTML' }],
});
const HTML_ANSWER = 'Berikut halamannya.\n```html\n<h1>Belajar</h1>\n```\nRINGKASAN: Halaman selesai';

interface Call { job: AiJob; agent: 'michael' | 'alex'; resolve: (t: string) => void; reject: (e: unknown) => void; delta: boolean }
type Chat = Extract<SimEvent, { type: 'chat_message' }>;
type State = Extract<SimEvent, { type: 'agent_state_changed' }>;

const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

function setup(startMinute: number) {
  const engine = new SimEngine({ rng: mulberry32(3) });
  const office = new Office(engine);
  office.command({ cmd: 'jump', minute: startMinute });
  const events: SimEvent[] = [];
  const activity: Partial<Record<AgentId, string>> = {};
  office.subscribe((evs) => {
    events.push(...evs);
    for (const e of evs) if (e.type === 'agent_state_changed') activity[e.agent] = e.activity;
  });
  const calls: Call[] = [];
  let planned = false;
  const queue = {
    run: (job: AiJob) => {
      if (!planned) { planned = true; return Promise.resolve({ text: PLAN }); }
      return new Promise<{ text: string }>((resolve, reject) => {
        calls.push({ job, agent: calls.length === 0 ? 'michael' : 'alex', resolve: (text) => resolve({ text }), reject, delta: false });
      });
    },
  };
  const dir = mkdtempSync(join(tmpdir(), 'kerja-'));
  dirs.push(dir);
  const orch = new Orchestrator(office, queue, loadConfig({ AI_API_KEY: 'k' }), new ResultStore(dir));
  /** Jalankan kantor sampai cond benar; tick dipanggil tiap langkah untuk mengatur jawaban model tiruan. */
  const drive = async (cond: () => boolean, tick: () => void = () => {}, maxSteps = 20000) => {
    for (let i = 0; i < maxSteps && !cond(); i++) {
      tick();
      office.step(0.1);
      await new Promise((r) => setImmediate(r));
    }
  };
  const finished = () => events.find((e) => e.type === 'order_finished') as Extract<SimEvent, { type: 'order_finished' }> | undefined;
  const chats = () => events.filter((e): e is Chat => e.type === 'chat_message');
  return { engine, office, events, activity, calls, orch, drive, finished, chats };
}

describe('Orchestrator: agent spesialis', () => {
  it('dua langkah dikerjakan AI, hasil dikirim ke chat, pesanan selesai', async () => {
    const t = setup(540);
    await t.orch.handleChat('buat landing page pendidikan');
    await t.drive(() => t.finished() !== undefined, () => {
      for (const c of t.calls) {
        if (!c.delta && t.activity[c.agent] === 'thinking') { c.job.onDelta?.('Ber'); c.delta = true; }
        else if (c.delta && t.activity[c.agent] === 'working') c.resolve(HTML_ANSWER);
      }
    });
    expect(t.finished()).toMatchObject({ cancelled: false });
    expect(t.events.filter((e) => e.type === 'result_ready')).toHaveLength(2);
    expect(t.calls[0].job).toMatchObject({ priority: 'order', maxTokens: 3000 });
    expect(t.calls[1].job.maxTokens).toBe(12000);
    expect(t.calls[1].job.messages.map((m) => m.content).join('\n')).toContain('Belajar');   // hasil Michael ikut ke Alex
    const michael = t.events.filter((e): e is State => e.type === 'agent_state_changed' && e.agent === 'michael');
    expect(michael.some((e) => e.activity === 'thinking' && e.text.startsWith('Berpikir: '))).toBe(true);
    expect(michael.some((e) => e.activity === 'working' && e.text.startsWith('Mengetik: '))).toBe(true);
    const alexChat = t.chats().find((c) => c.from === 'alex')!;
    expect(alexChat.text).toBe('Halaman selesai');
    expect(alexChat.attachments[0].preview).toBe('html');
    const last = t.chats().at(-1)!;
    expect(last.from).toBe('ceo');
    expect(last.text).toBe('Ini hasil lengkap untuk "Landing page pendidikan".');
    expect(last.attachments).toHaveLength(2);
  });

  it('langkah yang gagal dilaporkan dan pesanan tetap selesai', async () => {
    const t = setup(540);
    await t.orch.handleChat('buat landing page');
    await t.drive(() => t.finished() !== undefined, () => {
      for (const c of t.calls) {
        if (c.delta) continue;
        c.delta = true;
        if (c.agent === 'michael') c.reject(new Error('Model AI sedang penuh'));
        else c.resolve(HTML_ANSWER);
      }
    });
    expect(t.finished()).toMatchObject({ cancelled: false });
    expect(t.chats().find((c) => c.from === 'michael')?.text).toBe('Maaf, saya gagal mengerjakan: Model AI sedang penuh');
    expect(t.events.filter((e) => e.type === 'result_ready')).toHaveLength(1);
  });

  it('lompat jam saat model bekerja: panggilan dihentikan dan tidak ada hasil susulan', async () => {
    const t = setup(540);
    await t.orch.handleChat('buat landing page');
    await t.drive(() => t.calls.length === 2, () => {
      const c = t.calls[0];
      if (c && !c.delta) { c.delta = true; c.resolve(HTML_ANSWER); }
    });
    const alex = t.calls[1];
    expect(alex.job.signal?.aborted).toBe(false);
    t.office.command({ cmd: 'jump', minute: 800 });
    expect(alex.job.signal?.aborted).toBe(true);
    const before = t.events.filter((e) => e.type === 'result_ready').length;
    alex.resolve(HTML_ANSWER);              // jawaban terlambat tetap datang
    await t.drive(() => false, () => {}, 50);
    expect(t.events.filter((e) => e.type === 'result_ready')).toHaveLength(before);
    expect(t.finished()).toMatchObject({ cancelled: true });
    expect(t.chats().at(-1)?.text).toBe('Pesanan dibatalkan karena waktu kantor berubah. Hasil yang sudah jadi tetap tersimpan.');
  });

  it('jawaban yang datang saat istirahat: pesanan ditunda lalu selesai setelah 13:00', async () => {
    const t = setup(710);
    await t.orch.handleChat('buat landing page');
    await t.drive(() => t.finished() !== undefined, () => {
      for (const c of t.calls) if (!c.delta && t.engine.clock.minute >= 725) { c.delta = true; c.resolve(HTML_ANSWER); }
    }, 40000);
    expect(t.events.some((e) => e.type === 'order_step_changed' && e.paused === 'istirahat')).toBe(true);
    expect(t.finished()).toMatchObject({ cancelled: false });
    expect(t.engine.clock.minute).toBeGreaterThan(780);
  });
});

describe('summarize', () => {
  it('memakai baris RINGKASAN, atau awal teks tanpa blok kode', async () => {
    const { summarize } = await import('./orchestrator');
    expect(summarize('isi\n**RINGKASAN:** Poster siap')).toBe('Poster siap');
    expect(summarize('```html\n<h1>x</h1>\n```\nHalaman   landing selesai.')).toBe('Halaman landing selesai.');
    expect(summarize('K'.repeat(200))).toHaveLength(120);
    expect(summarize('```svg\n<svg></svg>\n```')).toBe('Tugas selesai.');
  });
});
