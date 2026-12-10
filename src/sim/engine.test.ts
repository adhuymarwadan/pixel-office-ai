import { describe, expect, it } from 'vitest';
import { MINUTES_PER_SECOND } from './constants';
import { MAX_DT, SimEngine, SPEECH_GAP_SECONDS } from './engine';
import { OFFICE, roomAt } from './map';
import { ROSTER } from './roster';
import { phaseAt } from './schedule';
import type { AgentId, SimEvent, Vec2 } from './types';

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STAFF = ROSTER.filter((a) => a.id !== 'customer').map((a) => a.id);
const STEP = 0.1;
const isBlocked = (p: Vec2) => OFFICE.blocked[Math.floor(p.z)][Math.floor(p.x)];

interface Logged { t: number; minute: number; e: SimEvent }
interface DayRun {
  events: Logged[];
  snapshots: Record<number, Record<string, Vec2 | null>>;
  blockedHits: string[];
  wrapped: boolean;
}

/** Satu hari penuh dari awal sampai lewat pergantian hari, dengan langkah 0.1 detik. */
function runDay(): DayRun {
  const engine = new SimEngine({ rng: mulberry32(7) });
  const marks = [510, 600, 740, 910, 1049.5];
  const snapshots: DayRun['snapshots'] = {};
  const events: Logged[] = [];
  const blockedHits: string[] = [];
  let t = 0;
  let wrapped = false;
  for (let i = 0; i < 20000 && !wrapped; i++) {
    const out = engine.advance(STEP);
    t += STEP;
    for (const e of out) {
      events.push({ t, minute: engine.clock.minute, e });
      if (e.type === 'clock_tick' && e.minute === 480) wrapped = true;
    }
    for (const id of STAFF) {
      const p = engine.positionOf(id);
      if (p && isBlocked(p)) blockedHits.push(`${id} @ ${engine.clock.minute.toFixed(1)}`);
    }
    for (const m of marks) {
      if (!snapshots[m] && engine.clock.minute >= m && !wrapped) {
        snapshots[m] = Object.fromEntries(ROSTER.map((a) => [a.id, engine.positionOf(a.id)]));
      }
    }
  }
  return { events, snapshots, blockedHits, wrapped };
}

const day = runDay();

describe('SimEngine: satu hari kantor', () => {
  it('08:30 semua agent sudah di kantor, customer tidak', () => {
    const snap = day.snapshots[510];
    for (const id of STAFF) expect(snap[id]).not.toBeNull();
    expect(snap.customer).toBeNull();
  });

  it('Maya mengumumkan istirahat antara 11:50 dan 12:00', () => {
    const said = day.events.filter((l) => l.e.type === 'agent_said' && l.e.agent === 'maya' && l.e.line.includes('istirahat') && l.minute >= 710 && l.minute < 720);
    expect(said.length).toBeGreaterThan(0);
  });

  it('12:20 semua di ruang istirahat, 15:10 semua di ruang rapat', () => {
    for (const id of STAFF) expect(roomAt(OFFICE, day.snapshots[740][id]!)).toBe('lounge');
    for (const id of STAFF) expect(roomAt(OFFICE, day.snapshots[910][id]!)).toBe('meeting');
  });

  it('setelah 17:29 semua sudah pulang, lalu hari berganti ke 08:00', () => {
    for (const a of ROSTER) expect(day.snapshots[1049.5][a.id]).toBeNull();
    expect(day.wrapped).toBe(true);
  });

  it('tidak pernah berada di sel terblokir', () => {
    expect(day.blockedHits).toEqual([]);
  });

  it('jarak antar kalimat minimal SPEECH_GAP_SECONDS', () => {
    const said = day.events.filter((l) => l.e.type === 'agent_said');
    expect(said.length).toBeGreaterThan(10);
    for (let i = 1; i < said.length; i++) {
      expect(said[i].t - said[i - 1].t).toBeGreaterThanOrEqual(SPEECH_GAP_SECONDS - 1e-6);
    }
  });

  it('pukul 10:00 teks kerja terakhir 10 agent berbeda', () => {
    const last: Partial<Record<AgentId, string>> = {};
    for (const l of day.events) {
      if (l.minute > 600) break;
      if (l.e.type === 'agent_state_changed' && l.e.activity === 'working') last[l.e.agent] = l.e.text;
    }
    const texts = STAFF.map((id) => last[id]);
    for (const t of texts) expect(t).toBeTruthy();
    expect(new Set(texts).size).toBe(10);
  });

  it('ada pasangan berdiskusi antara 09:00 dan 12:00', () => {
    const who = new Set(
      day.events
        .filter((l) => l.minute >= 540 && l.minute < 720 && l.e.type === 'agent_state_changed' && l.e.activity === 'discussing')
        .map((l) => (l.e as { agent: AgentId }).agent),
    );
    expect(who.size).toBeGreaterThanOrEqual(2);
  });

  it('ada obrolan saat istirahat', () => {
    expect(day.events.some((l) => l.e.type === 'agent_said' && phaseAt(l.minute) === 'break')).toBe(true);
  });
});

describe('SimEngine: kendali', () => {
  it('dua engine ber-seed sama menghasilkan event identik', () => {
    const run = (start?: number) => {
      const e = new SimEngine({ rng: mulberry32(99) });
      const out: SimEvent[] = start === undefined ? [] : e.jumpTo(start);
      const end = (start ?? 480) + 5;
      while (e.clock.minute < end) out.push(...e.advance(STEP));
      return JSON.stringify(out);
    };
    expect(run()).toBe(run());
    expect(run(600)).toBe(run(600));
  });

  it.each([480, 545, 720, 725, 779, 900, 915, 1019, 1030])('jumpTo(%i) menaruh agent sesuai fase', (m) => {
    const e = new SimEngine({ rng: mulberry32(1) });
    e.advance(STEP);
    e.jumpTo(m);
    const phase = phaseAt(m);
    for (const def of ROSTER.filter((a) => a.id !== 'customer')) {
      const p = e.positionOf(def.id);
      if (phase === 'departure') { expect(p).toBeNull(); continue; }
      expect(p).not.toBeNull();
      expect(isBlocked(p!)).toBe(false);
      const want = phase === 'break' ? 'lounge' : phase === 'meeting' ? 'meeting' : def.room;
      expect(roomAt(OFFICE, p!)).toBe(want);
    }
  });

  it('dt besar dipotong MAX_DT', () => {
    const e = new SimEngine({ rng: mulberry32(1) });
    const before = e.clock.minute;
    e.advance(60);
    expect(e.clock.minute - before).toBeLessThanOrEqual(MAX_DT * MINUTES_PER_SECOND + 1e-9);
  });

  it('clock_tick hanya saat menit bulat berganti', () => {
    const e = new SimEngine({ rng: mulberry32(1) });
    e.jumpTo(600.5);
    const dt = 1 / MINUTES_PER_SECOND / 10;
    let ticks = 0;
    for (let i = 0; i < 10; i++) ticks += e.advance(dt).filter((x) => x.type === 'clock_tick').length;
    expect(ticks).toBe(1);
  });

  it('saat dijeda tidak ada yang bergerak', () => {
    const e = new SimEngine({ rng: mulberry32(1) });
    e.jumpTo(600);
    e.setPaused(true);
    const before = JSON.stringify(STAFF.map((id) => e.positionOf(id)));
    expect(e.advance(0.2)).toEqual([]);
    expect(e.clock.minute).toBe(600);
    expect(JSON.stringify(STAFF.map((id) => e.positionOf(id)))).toBe(before);
  });

  it('restart mengosongkan kantor dan kembali ke 08:00', () => {
    const e = new SimEngine({ rng: mulberry32(1) });
    e.jumpTo(600);
    const out = e.restart();
    expect(e.clock.minute).toBe(480);
    for (const id of STAFF) expect(e.positionOf(id)).toBeNull();
    expect(out).toContainEqual({ type: 'clock_tick', minute: 480, phase: 'arrival' });
  });
});
