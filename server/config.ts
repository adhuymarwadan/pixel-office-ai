/** Pengaturan AI dari server/.env. Berganti penyedia cukup dengan mengubah .env (spec 10.2). */
export interface AiConfig {
  baseUrl: string;
  apiKey: string;
  models: { ceo: string; specialist: string; chat: string; fallback: string };
  rpm: number;
  timeoutMs: number;
  maxRetries: number;
  pricePerMTok: { in: number; out: number };
  budgetUsd: number;
  dailyBudgetUsd: number;
  chat: boolean;
  /** Takaran berpikir model (OpenRouter `reasoning.effort`); null = tidak dikirim. */
  reasoningEffort: 'low' | 'medium' | 'high' | null;
  ready: boolean;
  reason: string | null;
}

const FREE = 'orcarouter/free';

function num(v: string | undefined, def: number): number {
  if (v === undefined || v.trim() === '') return def;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : def;
}

function effort(v: string | undefined): AiConfig['reasoningEffort'] {
  const e = (v ?? '').trim().toLowerCase();
  return e === 'low' || e === 'medium' || e === 'high' ? e : null;
}

export function loadConfig(env: Record<string, string | undefined>): AiConfig {
  const apiKey = (env.AI_API_KEY ?? '').trim();
  return {
    baseUrl: (env.AI_BASE_URL ?? '').trim().replace(/\/+$/, '') || 'https://api.orcarouter.ai/v1',
    apiKey,
    models: {
      ceo: env.AI_MODEL_CEO?.trim() || FREE,
      specialist: env.AI_MODEL_SPECIALIST?.trim() || FREE,
      chat: env.AI_MODEL_CHAT?.trim() || FREE,
      fallback: env.AI_MODEL_FALLBACK?.trim() ?? '',
    },
    rpm: Math.max(1, Math.floor(num(env.AI_RPM, 10))),
    timeoutMs: num(env.AI_TIMEOUT_MS, 60000),
    maxRetries: Math.floor(num(env.AI_MAX_RETRIES, 2)),
    pricePerMTok: { in: num(env.AI_PRICE_IN_PER_MTOK, 0), out: num(env.AI_PRICE_OUT_PER_MTOK, 0) },
    budgetUsd: num(env.AI_BUDGET_USD, 3.5),
    dailyBudgetUsd: num(env.AI_DAILY_BUDGET_USD, 3.5),
    chat: (env.AI_CHAT ?? 'on').trim().toLowerCase() !== 'off',
    reasoningEffort: effort(env.AI_REASONING_EFFORT),
    ready: apiKey !== '',
    reason: apiKey !== '' ? null : 'Kunci API belum diisi di server/.env',
  };
}
