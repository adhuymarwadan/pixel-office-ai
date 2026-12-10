import { describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../config';
import { AiError, complete } from './client';

const cfg = loadConfig({ AI_API_KEY: 'kunci-uji' });

function sse(chunks: string[], init: ResponseInit = { status: 200 }): Response {
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(c) { for (const ch of chunks) c.enqueue(enc.encode(ch)); c.close(); },
  });
  return new Response(body, init);
}

describe('complete', () => {
  it('menggabungkan potongan SSE, memanggil onDelta, dan membaca usage', async () => {
    const fetchFn = vi.fn(async () => sse([
      'data: {"choices":[{"delta":{"content":"Halo"}}]}\n\nda',
      'ta: {"choices":[{"delta":{"content":" dunia"}}]}\n\n',
      'data: {"choices":[],"usage":{"prompt_tokens":12,"completion_tokens":5,"cost":0.0001}}\n\n',
      'data: [DONE]\n\n',
    ]));
    const deltas: string[] = [];
    const r = await complete(cfg, { model: 'm', messages: [{ role: 'user', content: 'hai' }], maxTokens: 50, onDelta: (t) => deltas.push(t) }, fetchFn as unknown as typeof fetch);
    expect(r).toEqual({ text: 'Halo dunia', usage: { in: 12, out: 5 }, costUsd: 0.0001 });
    expect(deltas).toEqual(['Halo', ' dunia']);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.orcarouter.ai/v1/chat/completions');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer kunci-uji');
    expect(JSON.parse(String(init.body))).toMatchObject({ model: 'm', max_tokens: 50, stream: true, stream_options: { include_usage: true } });
  });

  it('takaran berpikir dikirim hanya bila diatur', async () => {
    const answer = () => sse(['data: {"choices":[{"delta":{"content":"ok"}}]}\n\n', 'data: [DONE]\n\n']);
    const req = { model: 'm', messages: [], maxTokens: 5 };
    const withEffort = vi.fn(async () => answer());
    await complete(loadConfig({ AI_API_KEY: 'k', AI_REASONING_EFFORT: 'low' }), req, withEffort as unknown as typeof fetch);
    expect(JSON.parse(String((withEffort.mock.calls[0] as unknown as [string, RequestInit])[1].body)).reasoning).toEqual({ effort: 'low' });
    const without = vi.fn(async () => answer());
    await complete(cfg, req, without as unknown as typeof fetch);
    expect(JSON.parse(String((without.mock.calls[0] as unknown as [string, RequestInit])[1].body))).not.toHaveProperty('reasoning');
  });

  it('tanpa cost di usage → costUsd null', async () => {
    const fetchFn = async () => sse(['data: {"choices":[{"delta":{"content":"x"}}],"usage":{"prompt_tokens":1,"completion_tokens":1}}\n\ndata: [DONE]\n\n']);
    const r = await complete(cfg, { model: 'm', messages: [], maxTokens: 5 }, fetchFn as unknown as typeof fetch);
    expect(r.costUsd).toBeNull();
  });

  it('429 bisa dicoba lagi dan membaca retry-after', async () => {
    const fetchFn = async () => new Response('terlalu banyak', { status: 429, headers: { 'retry-after': '3' } });
    const err = await complete(cfg, { model: 'm', messages: [], maxTokens: 5 }, fetchFn as unknown as typeof fetch).catch((e) => e);
    expect(err).toBeInstanceOf(AiError);
    expect(err).toMatchObject({ status: 429, retryable: true, retryAfterMs: 3000 });
  });

  it('400 tidak dicoba lagi dan pesan error tidak memuat kunci', async () => {
    const fetchFn = async () => new Response('permintaan salah', { status: 400 });
    const err = await complete(cfg, { model: 'm', messages: [], maxTokens: 5 }, fetchFn as unknown as typeof fetch).catch((e) => e);
    expect(err).toMatchObject({ status: 400, retryable: false });
    expect(String(err.message)).not.toContain('kunci-uji');
  });

  it('429 tanpa header membaca retry_after_seconds dari body dan memberi pesan yang jelas', async () => {
    const body = JSON.stringify({ error: { code: 'free_rate_limited', message: 'Free model capacity is limited right now.', metadata: { retry_after_seconds: 350 } } });
    const fetchFn = async () => new Response(body, { status: 429 });
    const err = await complete(cfg, { model: 'm', messages: [], maxTokens: 5 }, fetchFn as unknown as typeof fetch).catch((e) => e);
    expect(err).toMatchObject({ status: 429, retryable: true, retryAfterMs: 350000 });
    expect(err.message).toBe('Model AI sedang penuh atau batas permintaan tercapai. Coba lagi sekitar 6 menit.');
  });
});
