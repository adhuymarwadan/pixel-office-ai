import { DAY_END } from './constants';
import type { Phase } from './types';

/** Fase hari kantor pada menit tertentu (spec 4.4). */
export function phaseAt(minute: number): Phase {
  if (minute < 540) return 'arrival';
  if (minute < 720) return 'work';
  if (minute < 780) return 'break';
  if (minute < 900) return 'work';
  if (minute < 930) return 'meeting';
  if (minute < DAY_END) return 'work';
  return 'departure';
}

/** Menit sejak 00:00 menjadi 'HH:MM'. */
export function formatTime(minute: number): string {
  const m = Math.floor(minute);
  const hh = String(Math.floor(m / 60) % 24).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}
