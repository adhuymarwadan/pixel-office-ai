import { describe, expect, it } from 'vitest';
import { loadConfig } from './config';

describe('loadConfig', () => {
  it('memakai nilai bawaan dan belum siap tanpa kunci', () => {
    expect(loadConfig({})).toEqual({
      baseUrl: 'https://api.orcarouter.ai/v1',
      apiKey: '',
      models: { ceo: 'orcarouter/free', specialist: 'orcarouter/free', chat: 'orcarouter/free', fallback: '' },
      rpm: 10, timeoutMs: 60000, maxRetries: 2,
      pricePerMTok: { in: 0, out: 0 },
      budgetUsd: 3.5, dailyBudgetUsd: 3.5,
      chat: true,
      reasoningEffort: null,
      ready: false, reason: 'Kunci API belum diisi di server/.env',
    });
  });

  it('membaca nilai dari env', () => {
    const c = loadConfig({ AI_API_KEY: 'kunci-uji', AI_RPM: '5', AI_CHAT: 'off', AI_MODEL_FALLBACK: 'cadangan', AI_PRICE_OUT_PER_MTOK: '0.6' });
    expect(c.rpm).toBe(5);
    expect(c.chat).toBe(false);
    expect(c.models.fallback).toBe('cadangan');
    expect(c.pricePerMTok.out).toBe(0.6);
    expect(c.ready).toBe(true);
    expect(c.reason).toBeNull();
  });

  it('takaran berpikir: low/medium/high, selain itu tidak dikirim', () => {
    expect(loadConfig({ AI_REASONING_EFFORT: 'low' }).reasoningEffort).toBe('low');
    expect(loadConfig({ AI_REASONING_EFFORT: ' HIGH ' }).reasoningEffort).toBe('high');
    expect(loadConfig({ AI_REASONING_EFFORT: 'sedikit' }).reasoningEffort).toBeNull();
    expect(loadConfig({ AI_REASONING_EFFORT: '' }).reasoningEffort).toBeNull();
  });

  it('angka yang rusak kembali ke bawaan', () => {
    expect(loadConfig({ AI_RPM: 'banyak' }).rpm).toBe(10);
  });
});
