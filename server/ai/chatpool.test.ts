import { describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../config';
import { ChatPool, cleanLine } from './chatpool';
import { AiError } from './client';
import { Memory } from './memory';
import { chatLineMessages } from './prompts';
import type { AiJob } from './queue';

function setup(opts: { answer?: string; orderWork?: boolean; env?: Record<string, string> } = {}) {
  const queue = {
    run: vi.fn(async (_job: AiJob) => ({ text: opts.answer ?? '"Halo semua!"\nbaris dua' })),
    hasOrderWork: vi.fn(() => opts.orderWork ?? false),
  };
  const memory = new Memory();
  memory.push('alex', 'Saya menyelesaikan: Halaman selesai');
  const cfg = loadConfig({ AI_API_KEY: 'k', ...opts.env });
  const pool = new ChatPool(queue, memory, cfg, () => ({ minute: 725, phase: 'break' }));
  return { queue, pool };
}

describe('ChatPool', () => {
  it('refill mengisi kalimat bersih untuk agent dengan stok paling sedikit', async () => {
    const { queue, pool } = setup();
    await pool.refill();
    expect(queue.run).toHaveBeenCalledTimes(1);
    const job = queue.run.mock.calls[0][0];
    expect(job.priority).toBe('chat');
    expect(job.model).toBe('orcarouter/free');
    expect(job.maxTokens).toBe(600);   // model yang berpikir dulu butuh ruang sebelum menjawab
    const agent = job.messages[0].content.match(/Kamu adalah (\w+)/)![1].toLowerCase() as 'ceo';
    expect(pool.take(agent)).toBe('Halo semua!');
    expect(pool.take(agent)).toBeUndefined();
  });

  it('paling banyak 2 kalimat per agent, lalu pindah ke agent lain', async () => {
    const { queue, pool } = setup();
    for (let i = 0; i < 20; i++) await pool.refill();
    expect(queue.run).toHaveBeenCalledTimes(20);   // 10 staf x 2
    await pool.refill();
    expect(queue.run).toHaveBeenCalledTimes(20);   // semua penuh: tidak memanggil lagi
  });

  it('tidak memanggil model saat ada pekerjaan pesanan, AI_CHAT=off, atau belum siap', async () => {
    for (const s of [setup({ orderWork: true }), setup({ env: { AI_CHAT: 'off' } }), setup({ env: { AI_API_KEY: '' } })]) {
      await s.pool.refill();
      expect(s.queue.run).not.toHaveBeenCalled();
    }
  });

  it('jawaban kosong atau gagal dibuang tanpa melempar', async () => {
    const empty = setup({ answer: '   ' });
    await empty.pool.refill();
    const failing = setup();
    failing.queue.run.mockRejectedValue(new Error('penuh'));
    await expect(failing.pool.refill()).resolves.toBeUndefined();
    for (const id of ['ceo', 'maya', 'alex'] as const) {
      expect(empty.pool.take(id)).toBeUndefined();
      expect(failing.pool.take(id)).toBeUndefined();
    }
  });
});

describe('ChatPool saat penyedia minta jeda', () => {
  it('tidak memanggil lagi sampai jeda dari penyedia lewat', async () => {
    let now = 1_000_000;
    const queue = { run: vi.fn(async (_job: AiJob) => ({ text: 'Halo' })), hasOrderWork: () => false };
    queue.run.mockRejectedValueOnce(new AiError('penuh', 429, true, 60_000));
    const pool = new ChatPool(queue, new Memory(), loadConfig({ AI_API_KEY: 'k' }), () => ({ minute: 725, phase: 'break' }), () => now);
    await pool.refill();
    now += 30_000;
    await pool.refill();
    expect(queue.run).toHaveBeenCalledTimes(1);
    now += 31_000;
    await pool.refill();
    expect(queue.run).toHaveBeenCalledTimes(2);
  });
});

describe('cleanLine', () => {
  it('satu baris, tanpa kutip di ujung, paling panjang 120', () => {
    expect(cleanLine('"Halo semua!"\nbaris dua')).toBe('Halo semua!');
    expect(cleanLine('“Kopi dulu, yuk.”')).toBe('Kopi dulu, yuk.');
    expect(cleanLine('\n\n  Siap  ')).toBe('Siap');
    expect(cleanLine('x'.repeat(200))).toHaveLength(120);
    expect(cleanLine('  ')).toBe('');
  });
});

describe('chatLineMessages', () => {
  it('memuat kepribadian, jam, fase, dan catatan', () => {
    const [sys, user] = chatLineMessages('alex', 725, 'break', ['Saya menyelesaikan: Halaman selesai']);
    expect(sys.content).toContain('Alex');
    expect(sys.content).toContain('100 karakter');
    expect(user.content).toContain('12:05');
    expect(user.content).toContain('istirahat');
    expect(user.content).toContain('Saya menyelesaikan: Halaman selesai');
  });
});
