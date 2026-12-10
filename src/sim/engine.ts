import { CHAT_LINES, WORK_TEXT } from './chat';
import { SimClock } from './clock';
import { DAY_START, WALK_CELLS_PER_SECOND } from './constants';
import { OFFICE, roomAt } from './map';
import { findPath } from './path';
import { ROSTER } from './roster';
import { phaseAt } from './schedule';
import type { Activity, AgentId, Phase, RoomId, SimEvent, Vec2 } from './types';

export const MAX_DT = 0.25;            // detik; advance() memotong dt sebesar ini
export const SPEECH_GAP_SECONDS = 3;   // jarak minimal antar agent_said

type StaffId = Exclude<AgentId, 'customer'>;
type Mode = 'absent' | 'desk' | 'greet' | 'tour' | 'lounge' | 'meeting' | 'exit' | 'discuss-host' | 'discuss-guest';

const ARRIVAL_GAP = 3;          // menit antar kedatangan agent
const GREET_END = 510;          // Maya menyambut di lobby sampai 08:30
const TOUR_START = 710;         // Maya berkeliling mengumumkan istirahat mulai 11:50
const DISCUSS_SECONDS = 8;      // lama diskusi setelah tamu tiba

const cell = (x: number, z: number): Vec2 => ({ x: x + 0.5, z: z + 0.5 });
const copy = (p: Vec2): Vec2 => ({ x: p.x, z: p.z });

const STAFF: StaffId[] = ROSTER.filter((a) => a.id !== 'customer').map((a) => a.id as StaffId);
const DEF = Object.fromEntries(ROSTER.map((a) => [a.id, a])) as Record<AgentId, (typeof ROSTER)[number]>;
const GREET_SPOT = cell(21, 23);
const TOUR_POINTS = [cell(7, 4), cell(20, 5), cell(31, 5)];  // Teknologi, Desain, Riset

// Kursi rapat dipilih dekat pintu yang dilalui tiap tim; CEO dan Maya berdiri di ujung meja.
const S = OFFICE.meetingSeats;
const MEETING_SPOT: Record<StaffId, Vec2> = {
  ceo: cell(13, 14), maya: cell(21, 14),
  sarah: S[0], laras: S[1], michael: S[2], david: S[3],
  alex: S[4], rina: S[5], bima: S[6], raka: S[7],
};

const ANNOUNCE_LINE = 'Sebentar lagi istirahat! Ayo siap-siap ke ruang istirahat.';
const GREET_LINE = 'Selamat pagi, semuanya! Semangat kerja hari ini, ya!';

interface AgentRt {
  id: StaffId;
  index: number;
  present: boolean;
  pos: Vec2;
  path: Vec2[];
  mode: Mode;
  activity: Activity;
  timer: number;      // detik sampai berganti kerja/berpikir
}

interface Discussion { host: AgentRt; guest: AgentRt; spot: Vec2; endAt: number | null; lines: number }

export class SimEngine {
  readonly clock = new SimClock();
  private readonly rng: () => number;
  private readonly agents: AgentRt[];
  private out: SimEvent[] = [];
  private time = 0;                       // detik nyata yang sudah berjalan
  private lastSpeech = -Infinity;
  private nextGroupTalk = 0;
  private nextDiscussAt = 0;
  private discussion: Discussion | null = null;
  private pending: { agent: StaffId; line: string } | null = null;
  private toured = false;
  private lastLine: Partial<Record<StaffId, string>> = {};
  private lastSpeaker: StaffId | null = null;

  constructor(opts?: { rng?: () => number }) {
    this.rng = opts?.rng ?? Math.random;
    this.agents = STAFF.map((id, index) => ({
      id, index, present: false, pos: copy(OFFICE.entrance), path: [], mode: 'absent', activity: 'absent', timer: 0,
    }));
  }

  setPaused(p: boolean): void {
    this.clock.paused = p;
  }

  positionOf(id: AgentId): Vec2 | null {
    const a = this.agents.find((x) => x.id === id);
    return a && a.present ? copy(a.pos) : null;
  }

  advance(dtSeconds: number): SimEvent[] {
    if (this.clock.paused) return [];
    const dt = Math.min(dtSeconds, MAX_DT);
    if (!(dt > 0)) return [];
    this.out = [];
    this.time += dt;
    const prev = Math.floor(this.clock.minute);
    const { dayWrapped } = this.clock.advance(dt);
    if (dayWrapped) this.newDay();
    const now = Math.floor(this.clock.minute);
    if (now !== prev || dayWrapped) this.tick();
    this.updateModes();
    this.move(dt);
    this.updateDesk(dt);
    this.updateDiscussion();
    this.updateSpeech();
    return this.out;
  }

  /** Lompat ke menit tertentu: semua agent langsung ditaruh sesuai fase (snap). */
  jumpTo(minute: number): SimEvent[] {
    this.out = [];
    this.clock.jumpTo(minute);
    this.resetTransient();
    const m = this.clock.minute;
    const phase = phaseAt(m);
    this.toured = m >= 720;
    for (const a of this.agents) {
      a.path = [];
      if (phase === 'departure') { this.hide(a); continue; }
      a.present = true;
      if (phase === 'break') this.place(a, 'lounge', OFFICE.loungeSpots[a.index], 'chatting', 'Mengobrol di ruang istirahat');
      else if (phase === 'meeting') this.place(a, 'meeting', MEETING_SPOT[a.id], 'meeting', 'Rapat harian');
      else this.place(a, 'desk', OFFICE.desk[a.id], 'working', WORK_TEXT[a.id]);
    }
    this.tick();
    return this.out;
  }

  /** Mulai ulang hari: kantor kosong, jam 08:00, agent datang lagi satu per satu. */
  restart(): SimEvent[] {
    this.out = [];
    this.clock.restart();
    this.resetTransient();
    this.toured = false;
    for (const a of this.agents) this.hide(a);
    this.tick();
    return this.out;
  }

  // ---------- jalannya hari ----------

  private resetTransient(): void {
    this.discussion = null;
    this.pending = null;
    this.nextDiscussAt = this.time;
    this.nextGroupTalk = this.time;
  }

  private newDay(): void {
    this.resetTransient();
    this.toured = false;
    for (const a of this.agents) if (a.present) this.hide(a);
  }

  private tick(): void {
    const minute = Math.floor(this.clock.minute);
    this.out.push({ type: 'clock_tick', minute, phase: phaseAt(minute) });
  }

  private desiredMode(a: AgentRt, m: number, phase: Phase): Mode {
    if (phase === 'departure') return a.present ? 'exit' : 'absent';
    if (!a.present && m < DAY_START + ARRIVAL_GAP * a.index) return 'absent';
    if (phase === 'break') return 'lounge';
    if (phase === 'meeting') return 'meeting';
    if (a.id === 'maya') {
      if (a.mode === 'tour') return 'tour';
      if (m >= TOUR_START && !this.toured) return 'tour';
      if (m < GREET_END && (a.mode === 'greet' || !a.present)) return 'greet';
    }
    if (a.mode === 'discuss-host' || a.mode === 'discuss-guest') return a.mode;
    return 'desk';
  }

  private updateModes(): void {
    const m = this.clock.minute;
    const phase = phaseAt(m);
    for (const a of this.agents) {
      const want = this.desiredMode(a, m, phase);
      if (want !== a.mode) this.setMode(a, want);
    }
  }

  private setMode(a: AgentRt, mode: Mode): void {
    const wasDiscussing = a.mode === 'discuss-host' || a.mode === 'discuss-guest';
    a.mode = mode;
    if (wasDiscussing && this.discussion) this.endDiscussion();
    if (mode === 'absent') { if (a.present) this.hide(a); return; }
    if (!a.present) {
      a.present = true;
      a.pos = copy(OFFICE.entrance);
      a.path = [];
      this.emit(a, 'walking', 'Datang ke kantor', [OFFICE.entrance], true, 'lobby');
    }
    switch (mode) {
      case 'desk': return this.walkTo(a, [OFFICE.desk[a.id]], 'Menuju meja');
      case 'greet': return this.walkTo(a, [GREET_SPOT], 'Menuju lobby');
      case 'tour':
        this.toured = true;
        this.pending = { agent: 'maya', line: ANNOUNCE_LINE };
        return this.walkTo(a, TOUR_POINTS, 'Mengumumkan jam istirahat');
      case 'lounge': return this.walkTo(a, [OFFICE.loungeSpots[a.index]], 'Menuju Ruang Istirahat');
      case 'meeting': return this.walkTo(a, [MEETING_SPOT[a.id]], 'Menuju Ruang Rapat');
      case 'exit': return this.walkTo(a, [OFFICE.entrance], 'Pulang');
      case 'discuss-guest': return this.walkTo(a, [this.discussion!.spot], `Menghampiri ${DEF[this.discussion!.host.id].name}`);
      case 'discuss-host': return; // tetap di meja sampai tamu datang
    }
  }

  /** Jalan menyusuri titik-titik secara berurutan. */
  private walkTo(a: AgentRt, points: Vec2[], text: string): void {
    const path: Vec2[] = [];
    let from = a.pos;
    for (const p of points) {
      const seg = findPath(OFFICE, from, p);
      if (seg.length === 0) continue;
      path.push(...seg);
      from = seg[seg.length - 1];
    }
    const dest = points[points.length - 1];
    if (path.length === 0) {
      a.pos = copy(dest);
      a.path = [];
      this.emit(a, 'walking', text, [dest], true, roomAt(OFFICE, dest));
      this.arrive(a);
      return;
    }
    a.path = path;
    this.emit(a, 'walking', text, path, false, roomAt(OFFICE, dest));
  }

  private arrive(a: AgentRt): void {
    switch (a.mode) {
      case 'desk': this.work(a); break;
      case 'greet':
        this.setActivity(a, 'chatting', 'Menyambut tim di lobby');
        this.pending = { agent: a.id, line: GREET_LINE };
        break;
      case 'tour': this.setMode(a, 'desk'); break;
      case 'lounge': this.setActivity(a, 'chatting', 'Mengobrol di ruang istirahat'); break;
      case 'meeting': this.setActivity(a, 'meeting', 'Rapat harian'); break;
      case 'exit': this.hide(a); break;
      case 'discuss-guest': {
        const d = this.discussion!;
        this.setActivity(d.guest, 'discussing', `Berdiskusi dengan ${DEF[d.host.id].name}`);
        this.setActivity(d.host, 'discussing', `Berdiskusi dengan ${DEF[d.guest.id].name}`);
        d.endAt = this.time + DISCUSS_SECONDS;
        break;
      }
    }
  }

  private move(dt: number): void {
    for (const a of this.agents) {
      if (!a.present || a.path.length === 0) continue;
      let rem = WALK_CELLS_PER_SECOND * dt;
      while (rem > 0 && a.path.length > 0) {
        const t = a.path[0];
        const dx = t.x - a.pos.x, dz = t.z - a.pos.z;
        const d = Math.hypot(dx, dz);
        if (d <= rem) {
          a.pos = copy(t);
          a.path.shift();
          rem -= d;
        } else {
          a.pos = { x: a.pos.x + (dx / d) * rem, z: a.pos.z + (dz / d) * rem };
          rem = 0;
        }
      }
      if (a.path.length === 0) this.arrive(a);
    }
  }

  // ---------- kerja, berpikir, diskusi ----------

  private work(a: AgentRt): void {
    this.setActivity(a, 'working', WORK_TEXT[a.id]);
    a.timer = 6 + this.rng() * 10;
  }

  private updateDesk(dt: number): void {
    for (const a of this.agents) {
      if (a.mode !== 'desk' || !a.present || a.path.length > 0) continue;
      if (a.activity !== 'working' && a.activity !== 'thinking') continue;
      a.timer -= dt;
      if (a.timer > 0) continue;
      if (a.activity === 'working') {
        this.setActivity(a, 'thinking', 'Berpikir');
        a.timer = 2 + this.rng() * 2;
      } else {
        this.work(a);
      }
    }
  }

  private updateDiscussion(): void {
    const d = this.discussion;
    if (d) {
      if (d.endAt !== null && this.time >= d.endAt) this.endDiscussion();
      return;
    }
    if (phaseAt(this.clock.minute) !== 'work' || this.time < this.nextDiscussAt) return;
    const idle = this.agents.filter((a) => a.mode === 'desk' && a.present && a.path.length === 0 && (a.activity === 'working' || a.activity === 'thinking'));
    const host = idle[Math.floor(this.rng() * idle.length)];
    const mates = host ? idle.filter((a) => a !== host && DEF[a.id].room === DEF[host.id].room) : [];
    const spot = host && this.spotBeside(OFFICE.desk[host.id]);
    if (!host || mates.length === 0 || !spot) {
      this.nextDiscussAt = this.time + 2;
      return;
    }
    const guest = mates[Math.floor(this.rng() * mates.length)];
    this.discussion = { host, guest, spot, endAt: null, lines: 0 };
    this.setMode(host, 'discuss-host');
    this.setMode(guest, 'discuss-guest');
  }

  /** Sel kosong di samping kursi, tempat tamu berdiri berhadapan. */
  private spotBeside(seat: Vec2): Vec2 | null {
    const sx = Math.floor(seat.x), sz = Math.floor(seat.z);
    const seats = Object.values(OFFICE.desk);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1]]) {
      const p = cell(sx + dx, sz + dz);
      const taken = seats.some((s) => Math.floor(s.x) === sx + dx && Math.floor(s.z) === sz + dz);
      if (!OFFICE.blocked[sz + dz]?.[sx + dx] && !taken) return p;
    }
    return null;
  }

  private endDiscussion(): void {
    const d = this.discussion!;
    this.discussion = null;
    this.nextDiscussAt = this.time + 15 + this.rng() * 20;
    if (d.host.mode === 'discuss-host') {
      d.host.mode = 'desk';
      this.work(d.host);
    }
    if (d.guest.mode === 'discuss-guest') this.setMode(d.guest, 'desk');
  }

  // ---------- bicara ----------

  private updateSpeech(): void {
    if (this.time - this.lastSpeech < SPEECH_GAP_SECONDS) return;
    if (this.pending) {
      const p = this.pending;
      this.pending = null;
      if (this.agents[STAFF.indexOf(p.agent)].present) this.say(p.agent, p.line);
      return;
    }
    const d = this.discussion;
    if (d && d.endAt !== null && d.lines < 2) {
      this.sayRandom(d.lines % 2 === 0 ? d.host.id : d.guest.id);
      d.lines++;
      return;
    }
    const phase = phaseAt(this.clock.minute);
    if ((phase !== 'break' && phase !== 'meeting') || this.time < this.nextGroupTalk) return;
    const group = this.agents.filter((a) => a.present && a.path.length === 0 && (a.activity === 'chatting' || a.activity === 'meeting'));
    const pool = group.length > 1 ? group.filter((a) => a.id !== this.lastSpeaker) : group;
    if (pool.length === 0) return;
    this.sayRandom(pool[Math.floor(this.rng() * pool.length)].id);
    this.nextGroupTalk = this.time + SPEECH_GAP_SECONDS + this.rng() * 2;
  }

  private sayRandom(id: StaffId): void {
    const lines = CHAT_LINES[id];
    let i = Math.floor(this.rng() * lines.length);
    if (lines[i] === this.lastLine[id]) i = (i + 1) % lines.length;
    this.say(id, lines[i]);
  }

  private say(id: StaffId, line: string): void {
    this.out.push({ type: 'agent_said', agent: id, line });
    this.lastSpeech = this.time;
    this.lastLine[id] = line;
    this.lastSpeaker = id;
  }

  // ---------- keluaran ----------

  private place(a: AgentRt, mode: Mode, dest: Vec2, activity: Activity, text: string): void {
    a.mode = mode;
    a.pos = copy(dest);
    a.activity = activity;
    a.timer = 6 + this.rng() * 10;
    this.emit(a, activity, text, [dest], true, roomAt(OFFICE, dest));
  }

  private hide(a: AgentRt): void {
    a.present = false;
    a.mode = 'absent';
    a.path = [];
    a.activity = 'absent';
    this.emit(a, 'absent', '', [], false, null);
  }

  private setActivity(a: AgentRt, activity: Activity, text: string): void {
    a.activity = activity;
    this.emit(a, activity, text, [], false, roomAt(OFFICE, a.pos));
  }

  private emit(a: AgentRt, activity: Activity, text: string, path: Vec2[], snap: boolean, room: RoomId | null): void {
    if (activity !== 'absent') a.activity = activity;
    this.out.push({ type: 'agent_state_changed', agent: a.id, activity, room, text, path: path.map(copy), snap });
  }
}
