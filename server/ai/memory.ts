import { ROSTER } from '../../src/sim/roster';
import type { SimEvent, StaffId } from '../../src/sim/types';

const KEEP = 5;
const STAFF = ROSTER.map((d) => d.id).filter((id): id is StaffId => id !== 'customer');

/** Ingatan kecil tiap staf: 5 kejadian terakhir, dipakai untuk obrolan AI. */
export class Memory {
  private readonly notes = new Map<StaffId, string[]>();

  push(agent: StaffId, note: string): void {
    const list = this.notes.get(agent) ?? [];
    list.push(note);
    this.notes.set(agent, list.slice(-KEEP));
  }

  recent(agent: StaffId): string[] {
    return [...(this.notes.get(agent) ?? [])];
  }

  /** Mencatat kejadian penting dari event kantor. */
  observe(events: SimEvent[]): void {
    for (const e of events) {
      if (e.type === 'order_started') for (const id of STAFF) this.push(id, `Pesanan baru: ${e.title}`);
      else if (e.type === 'result_ready') this.push(e.agent, `Saya menyelesaikan: ${e.summary}`);
      else if (e.type === 'order_finished') for (const id of STAFF) this.push(id, e.cancelled ? 'Pesanan dibatalkan' : 'Pesanan selesai');
    }
  }
}
