import { ORDERS } from '../src/sim/orders';
import type { AcceptCheck, OrderId, SimEvent } from '../src/sim/types';

/** Perintah dari browser ke server. */
export type ClientCmd =
  | { cmd: 'pause'; value: boolean } | { cmd: 'jump'; minute: number } | { cmd: 'restart' }
  | { cmd: 'order'; id: OrderId } | { cmd: 'chat'; text: string };

export interface AiInfo { ready: boolean; reason: string | null }

/** Pesan dari server ke browser. */
export type ServerMsg =
  | { kind: 'events'; events: SimEvent[] }
  | { kind: 'status'; paused: boolean; canAccept: AcceptCheck; ai: AiInfo };

export const MAX_CHAT_CHARS = 500;
const MIN_MINUTE = 480, MAX_MINUTE = 1079;

/** Ubah teks dari WebSocket menjadi perintah yang sah, atau null. */
export function parseCmd(raw: string): ClientCmd | null {
  let v: unknown;
  try { v = JSON.parse(raw); } catch { return null; }
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  switch (o.cmd) {
    case 'pause': return typeof o.value === 'boolean' ? { cmd: 'pause', value: o.value } : null;
    case 'jump':
      return typeof o.minute === 'number' && Number.isFinite(o.minute) && o.minute >= MIN_MINUTE && o.minute <= MAX_MINUTE
        ? { cmd: 'jump', minute: o.minute } : null;
    case 'restart': return { cmd: 'restart' };
    case 'order': return typeof o.id === 'string' && Object.hasOwn(ORDERS, o.id) ? { cmd: 'order', id: o.id as OrderId } : null;
    case 'chat': {
      if (typeof o.text !== 'string') return null;
      const text = o.text.trim();
      return text.length > 0 && text.length <= MAX_CHAT_CHARS ? { cmd: 'chat', text } : null;
    }
    default: return null;
  }
}
