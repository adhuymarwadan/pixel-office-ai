import type { AiConfig } from '../config';

export type Message = { role: 'system' | 'user' | 'assistant'; content: string };

export class AiError extends Error {
  constructor(message: string, readonly status: number, readonly retryable: boolean, readonly retryAfterMs: number | null = null) {
    super(message);
    this.name = 'AiError';
  }
}

export interface CompleteRequest {
  model: string;
  messages: Message[];
  maxTokens: number;
  signal?: AbortSignal;
  onDelta?: (text: string) => void;
}

export interface CompleteResult { text: string; usage: { in: number; out: number }; costUsd: number | null }

/** Ubah jawaban gagal penyedia menjadi AiError dengan pesan yang bisa ditampilkan ke pemilik. */
async function httpError(res: Response): Promise<AiError> {
  const body = await res.text().catch(() => '');
  let bodyRetry: number | null = null;
  let detail = body.slice(0, 200);
  try {
    const j = JSON.parse(body) as { error?: { message?: string; metadata?: { retry_after_seconds?: number } } };
    if (typeof j.error?.metadata?.retry_after_seconds === 'number') bodyRetry = j.error.metadata.retry_after_seconds;
    if (typeof j.error?.message === 'string') detail = j.error.message.slice(0, 200);
  } catch { /* body bukan JSON */ }
  const header = Number(res.headers.get('retry-after'));
  const seconds = Number.isFinite(header) && header > 0 ? header : bodyRetry;
  const retryAfterMs = seconds !== null && seconds > 0 ? seconds * 1000 : null;
  if (res.status === 429) {
    const when = seconds ? ` Coba lagi sekitar ${seconds < 60 ? `${Math.ceil(seconds)} detik` : `${Math.ceil(seconds / 60)} menit`}.` : ' Coba lagi sebentar lagi.';
    return new AiError(`Model AI sedang penuh atau batas permintaan tercapai.${when}`, 429, true, retryAfterMs);
  }
  return new AiError(`Penyedia model menjawab ${res.status}: ${detail}`, res.status, res.status >= 500, retryAfterMs);
}

/** Satu panggilan chat completions (format OpenAI) dengan streaming SSE. */
export async function complete(cfg: AiConfig, req: CompleteRequest, fetchFn: typeof fetch = fetch): Promise<CompleteResult> {
  const res = await fetchFn(`${cfg.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
    body: JSON.stringify({
      model: req.model, messages: req.messages, max_tokens: req.maxTokens,
      stream: true, stream_options: { include_usage: true },
      ...(cfg.reasoningEffort ? { reasoning: { effort: cfg.reasoningEffort } } : {}),
    }),
    signal: req.signal,
  });
  if (!res.ok) throw await httpError(res);
  if (!res.body) throw new AiError('Jawaban penyedia kosong', res.status, true);

  let text = '';
  let usage = { in: 0, out: 0 };
  let costUsd: number | null = null;
  let buf = '';
  let done = false;
  const handle = (line: string) => {
    const t = line.trim();
    if (!t.startsWith('data:')) return;
    const data = t.slice(5).trim();
    if (data === '[DONE]') { done = true; return; }
    let j: { choices?: { delta?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number } };
    try { j = JSON.parse(data); } catch { return; }
    const piece = j.choices?.[0]?.delta?.content;
    if (piece) { text += piece; req.onDelta?.(piece); }
    if (j.usage) {
      usage = { in: j.usage.prompt_tokens ?? 0, out: j.usage.completion_tokens ?? 0 };
      if (typeof j.usage.cost === 'number') costUsd = j.usage.cost;
    }
  };
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  while (!done) {
    const { value, done: end } = await reader.read();
    if (end) break;
    buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf('\n')) >= 0) {
      handle(buf.slice(0, nl));
      buf = buf.slice(nl + 1);
      if (done) break;
    }
  }
  if (!done && buf) handle(buf);
  if (done) await reader.cancel().catch(() => {});
  return { text, usage, costUsd };
}
