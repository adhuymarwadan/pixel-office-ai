import { DAY_START, DEPARTURE_END, MINUTES_PER_SECOND } from './constants';

/** Jam simulasi: berjalan dari 08:00 sampai 17:30, lalu mulai lagi 08:00. */
export class SimClock {
  minute = DAY_START;
  paused = false;

  advance(dtSeconds: number): { dayWrapped: boolean } {
    if (this.paused || dtSeconds <= 0) return { dayWrapped: false };
    this.minute += dtSeconds * MINUTES_PER_SECOND;
    if (this.minute >= DEPARTURE_END) {
      this.minute = DAY_START;
      return { dayWrapped: true };
    }
    return { dayWrapped: false };
  }

  /** Menit di luar hari kantor (sebelum 08:00 atau setelah 17:30) menjadi 08:00. */
  jumpTo(minute: number): void {
    this.minute = minute >= DAY_START && minute < DEPARTURE_END ? minute : DAY_START;
  }

  restart(): void {
    this.minute = DAY_START;
  }
}
