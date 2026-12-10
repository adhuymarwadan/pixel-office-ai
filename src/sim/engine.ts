import { CHAT_LINES, WORK_TEXT } from './chat';
import { SimClock } from './clock';
import { DAY_START, WALK_CELLS_PER_SECOND } from './constants';
import { OFFICE, roomAt } from './map';
import { buildSteps, ORDERS, type OrderStep } from './orders';
import { findPath } from './path';
import { ROSTER } from './roster';
import { phaseAt } from './schedule';
import type { AcceptCheck, Activity, AgentId, AiStatus, OrderId, OrderPlan, Phase, RoomId, SimEvent, StaffId, Vec2 } from './types';

export const MAX_DT = 0.25;            // detik; advance() memotong dt sebesar ini
export const SPEECH_GAP_SECONDS = 3;   // jarak minimal antar agent_said

type Mode =
  | 'absent' | 'desk' | 'greet' | 'tour' | 'lounge' | 'meeting' | 'exit'
  | 'discuss-host' | 'discuss-guest'
  | 'order' | 'wait';                  // ikut langkah pesanan / customer menunggu di sofa

const ARRIVAL_GAP = 3;          // menit antar kedatangan agent
const GREET_END = 510;          // Maya menyambut di lobby sampai 08:30
const TOUR_START = 710;         // Maya berkeliling mengumumkan istirahat mulai 11:50
const DISCUSS_SECONDS = 8;      // lama diskusi setelah tamu tiba
const ORDER_OPEN = 480;         // pesanan boleh diterima 08:00 ...
const ORDER_CLOSE = 960;        // ... sampai sebelum 16:00

// Lama tiap jenis langkah pesanan (detik nyata) setelah semua yang terlibat tiba di tempat.
// Disetel agar pesanan terpanjang yang diterima di akhir 15:59 selesai paling lambat 16:58 (tes 20 seed),
// termasuk jeda perayaan agent langkah kerja terakhir sebelum ke ruang rapat.
const ORDER_HOLD = { intake: 2, briefing: 3, work: 2.5, review: 2, handover: 2 } as const;
const CELEBRATE_SECONDS = 2;

const cell = (x: number, z: number): Vec2 => ({ x: x + 0.5, z: z + 0.5 });
const copy = (p: Vec2): Vec2 => ({ x: p.x, z: p.z });
const isStaff = (id: AgentId): id is StaffId => id !== 'customer';
const cut = (t: string, n: number): string => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

const DEF = Object.fromEntries(ROSTER.map((a) => [a.id, a])) as Record<AgentId, (typeof ROSTER)[number]>;
const GREET_SPOT = cell(21, 23);
const TOUR_POINTS = [cell(7, 4), cell(20, 5), cell(31, 5)];  // Teknologi, Desain, Riset
const CEO_ORDER_SPOT = cell(6, 20);                         // di balik meja PESANAN
const CEO_HANDOVER_SPOT = cell(18, 22);                     // di samping titik serah terima
const CUSTOMER_MEETING_SPOT = cell(17, 16);

// Kursi rapat dipilih dekat pintu yang dilalui tiap tim; CEO dan Maya berdiri di ujung meja.
const S = OFFICE.meetingSeats;
const MEETING_SPOT: Record<StaffId, Vec2> = {
  ceo: cell(13, 14), maya: cell(21, 14),
  sarah: S[0], laras: S[1], michael: S[2], david: S[3],
  alex: S[4], rina: S[5], bima: S[6], raka: S[7],
};

const ANNOUNCE_LINE = 'Sebentar lagi istirahat! Ayo siap-siap ke ruang istirahat.';
const GREET_LINE = 'Selamat pagi, semuanya! Semangat kerja hari ini, ya!';

type StepKind = keyof typeof ORDER_HOLD;
interface Target { spot: Vec2; activity: Activity; text: string; walkText: string }

interface AgentRt {
  id: AgentId;
  index: number;
  present: boolean;
  pos: Vec2;
  path: Vec2[];
  mode: Mode;
  activity: Activity;
  text: string;       // teks aktivitas terakhir (untuk snapshot)
  timer: number;      // detik sampai berganti kerja/berpikir/merayakan
}

interface Discussion { host: AgentRt; guest: AgentRt; spot: Vec2; endAt: number | null; lines: number }

interface OrderRt {
  id: string;
  title: string;
  steps: OrderStep[];
  tasks: Record<number, string>;   // tugas rencana per stepIndex (pesanan AI)
  gated: boolean;                  // langkah kerja menunggu releaseStep
  released: Set<number>;
  step: number;
  stage: 'steps' | 'leaving';
  paused: 'istirahat' | 'rapat' | null;
  holdLeft: number;
  spoke: boolean;
  leaveLeft: number;
}

export class SimEngine {
  readonly clock = new SimClock();
  private readonly rng: () => number;
  private readonly pickLine: ((id: StaffId) => string | undefined) | undefined;
  private readonly agents: AgentRt[];
  private out: SimEvent[] = [];
  private time = 0;                       // detik nyata yang sudah berjalan
  private lastSpeech = -Infinity;
  private nextGroupTalk = 0;
  private nextDiscussAt = 0;
  private discussion: Discussion | null = null;
  private speech: { agent: AgentId; line: string }[] = [];
  private toured = false;
  private order: OrderRt | null = null;
  private lastLine: Partial<Record<AgentId, string>> = {};
  private lastSpeaker: AgentId | null = null;
  private planning = false;
  private aiStatus = new Map<StaffId, { status: Exclude<AiStatus, null>; task: string }>();

  constructor(opts?: { rng?: () => number; pickLine?: (id: StaffId) => string | undefined }) {
    this.rng = opts?.rng ?? Math.random;
    this.pickLine = opts?.pickLine;
    this.agents = ROSTER.map((def, index) => ({
      id: def.id, index, present: false, pos: copy(OFFICE.entrance), path: [], mode: 'absent', activity: 'absent', text: '', timer: 0,
    }));
  }

  setPaused(p: boolean): void {
    this.clock.paused = p;
  }

  positionOf(id: AgentId): Vec2 | null {
    const a = this.rt(id);
    return a.present ? copy(a.pos) : null;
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
    this.updateOrder(dt);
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
    this.cancelOrder();
    this.clock.jumpTo(minute);
    this.resetTransient();
    const m = this.clock.minute;
    const phase = phaseAt(m);
    this.toured = m >= 720;
    for (const a of this.agents) {
      a.path = [];
      if (!isStaff(a.id) || phase === 'departure') { this.hide(a); continue; }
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
    this.cancelOrder();
    this.clock.restart();
    this.resetTransient();
    this.toured = false;
    for (const a of this.agents) this.hide(a);
    this.tick();
    return this.out;
  }

  canAcceptOrder(): AcceptCheck {
    if (this.order) return { ok: false, reason: 'Pesanan lain sedang berjalan' };
    if (this.planning) return { ok: false, reason: 'CEO sedang menyusun rencana' };
    const m = this.clock.minute;
    if (m < ORDER_OPEN || m >= ORDER_CLOSE) return { ok: false, reason: 'Di luar jam 08:00 sampai 16:00' };
    const phase = phaseAt(m);
    if (phase === 'break') return { ok: false, reason: 'Sedang istirahat' };
    if (phase === 'meeting') return { ok: false, reason: 'Sedang rapat harian' };
    return { ok: true };
  }

  acceptOrder(id: OrderId): SimEvent[] {
    return this.startOrder(id, ORDERS[id].title, ORDERS[id].steps, {}, false);
  }

  /** Pesanan dari rencana CEO. Langkah kerja ke-i rencana = stepIndex i + 2. */
  acceptPlan(plan: OrderPlan, opts: { gated: boolean }): SimEvent[] {
    if (plan.steps.length < 1 || plan.steps.length > 6) return [];
    const work = plan.steps.map((s) => ({ label: `${DEF[s.agent].name}: ${cut(s.task, 60)}`, agents: [s.agent] as AgentId[] }));
    const tasks = Object.fromEntries(plan.steps.map((s, i) => [i + 2, s.task]));
    return this.startOrder(plan.id, plan.title, buildSteps(work), tasks, opts.gated);
  }

  /** Hasil AI untuk langkah ini sudah masuk; boleh datang sebelum langkahnya tercapai. */
  releaseStep(stepIndex: number): void {
    this.order?.released.add(stepIndex);
  }

  /** CEO menyusun rencana di mejanya; selama itu pesanan baru ditolak. */
  setPlanning(on: boolean): SimEvent[] {
    this.out = [];
    this.planning = on;
    const ceo = this.rt('ceo');
    if (ceo.present && ceo.mode === 'desk' && ceo.path.length === 0) this.work(ceo);
    return this.out;
  }

  /** Status panggilan AI agent: menunggu → berpikir, mengalir → mengetik. */
  setAiStatus(agent: StaffId, status: AiStatus, task: string): SimEvent[] {
    this.out = [];
    if (status === null) this.aiStatus.delete(agent);
    else this.aiStatus.set(agent, { status, task });
    const a = this.rt(agent);
    if (a.present && a.mode === 'order' && a.path.length === 0 && this.claims(agent)) {
      const t = this.orderTarget(agent);
      this.setActivity(a, t.activity, t.text);
    }
    return this.out;
  }

  /** Kalimat dari luar (mis. ringkasan hasil AI); ikut antrean bicara biasa. */
  say(agent: AgentId, line: string): void {
    this.speech.push({ agent, line });
  }

  /** Keadaan sekarang sebagai event, untuk tampilan yang baru tersambung. */
  snapshot(): SimEvent[] {
    const minute = Math.floor(this.clock.minute);
    const out: SimEvent[] = [{ type: 'clock_tick', minute, phase: phaseAt(minute) }];
    for (const a of this.agents) {
      if (!a.present) {
        out.push({ type: 'agent_state_changed', agent: a.id, activity: 'absent', room: null, text: '', path: [], snap: false });
        continue;
      }
      out.push({ type: 'agent_state_changed', agent: a.id, activity: a.activity, room: roomAt(OFFICE, a.pos), text: a.text, path: [copy(a.pos)], snap: true });
      if (a.path.length > 0) {
        const dest = a.path[a.path.length - 1];
        out.push({ type: 'agent_state_changed', agent: a.id, activity: a.activity, room: roomAt(OFFICE, dest), text: a.text, path: a.path.map(copy), snap: false });
      }
    }
    const o = this.order;
    if (o) {
      out.push({ type: 'order_started', order: o.id, title: o.title, steps: o.steps.map((s) => s.label) });
      out.push({ type: 'order_step_changed', order: o.id, stepIndex: o.step, paused: o.paused });
    }
    return out;
  }

  private startOrder(id: string, title: string, steps: OrderStep[], tasks: Record<number, string>, gated: boolean): SimEvent[] {
    if (!this.canAcceptOrder().ok) return [];
    this.out = [];
    this.order = {
      id, title, steps, tasks, gated, released: new Set(),
      step: 0, stage: 'steps', paused: null, holdLeft: 0, spoke: false, leaveLeft: 0,
    };
    this.order.holdLeft = this.holdFor(0);
    this.aiStatus.clear();
    this.out.push({ type: 'order_started', order: id, title, steps: steps.map((s) => s.label) });
    this.out.push({ type: 'order_step_changed', order: id, stepIndex: 0, paused: null });
    this.updateModes();
    return this.out;
  }

  // ---------- jalannya hari ----------

  private rt(id: AgentId): AgentRt {
    return this.agents.find((a) => a.id === id)!;
  }

  private resetTransient(): void {
    this.discussion = null;
    this.speech = [];
    this.nextDiscussAt = this.time;
    this.nextGroupTalk = this.time;
  }

  private newDay(): void {
    this.cancelOrder();
    this.resetTransient();
    this.toured = false;
    for (const a of this.agents) if (a.present) this.hide(a);
  }

  private tick(): void {
    const minute = Math.floor(this.clock.minute);
    this.out.push({ type: 'clock_tick', minute, phase: phaseAt(minute) });
  }

  private desiredMode(a: AgentRt, m: number, phase: Phase): Mode {
    if (!isStaff(a.id)) return this.customerMode(a);
    if (phase === 'departure') return a.present ? 'exit' : 'absent';
    if (phase === 'break') return a.present || m >= this.arrivalOf(a) ? 'lounge' : 'absent';
    if (phase === 'meeting') return a.present || m >= this.arrivalOf(a) ? 'meeting' : 'absent';
    if (a.mode === 'desk' && a.activity === 'celebrating' && a.timer > 0) return 'desk';  // selesaikan dulu perayaan
    if (this.claims(a.id)) return 'order';
    if (!a.present && m < this.arrivalOf(a)) return 'absent';
    if (a.id === 'maya') {
      if (a.mode === 'tour') return 'tour';
      if (m >= TOUR_START && !this.toured) return 'tour';
      if (m < GREET_END && (a.mode === 'greet' || !a.present)) return 'greet';
    }
    if (a.mode === 'discuss-host' || a.mode === 'discuss-guest') return a.mode;
    return 'desk';
  }

  private arrivalOf(a: AgentRt): number {
    return DAY_START + ARRIVAL_GAP * a.index;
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
    const id = a.id as StaffId;
    switch (mode) {
      case 'desk': return this.walkTo(a, [OFFICE.desk[id]], 'Menuju meja');
      case 'greet': return this.walkTo(a, [GREET_SPOT], 'Menuju lobby');
      case 'tour':
        this.toured = true;
        this.speech.unshift({ agent: 'maya', line: ANNOUNCE_LINE });
        return this.walkTo(a, TOUR_POINTS, 'Mengumumkan jam istirahat');
      case 'lounge': return this.walkTo(a, [OFFICE.loungeSpots[a.index]], 'Menuju Ruang Istirahat');
      case 'meeting': return this.walkTo(a, [MEETING_SPOT[id]], 'Menuju Ruang Rapat');
      case 'exit': return this.walkTo(a, [OFFICE.entrance], 'Pulang');
      case 'discuss-guest': return this.walkTo(a, [this.discussion!.spot], `Menghampiri ${DEF[this.discussion!.host.id].name}`);
      case 'discuss-host': return; // tetap di meja sampai tamu datang
      case 'wait': return this.walkTo(a, [OFFICE.lobbySofa], 'Menuju sofa lobby');
      case 'order': {
        const t = this.orderTarget(a.id);
        return this.walkTo(a, [t.spot], t.walkText);
      }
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
        this.speech.push({ agent: a.id, line: GREET_LINE });
        break;
      case 'tour': this.setMode(a, 'desk'); break;
      case 'lounge': this.setActivity(a, 'chatting', 'Mengobrol di ruang istirahat'); break;
      case 'meeting': this.setActivity(a, 'meeting', 'Rapat harian'); break;
      case 'exit':
        this.hide(a);
        if (a.id === 'customer' && this.order) this.finishOrder(false);
        break;
      case 'discuss-guest': {
        const d = this.discussion!;
        this.setActivity(d.guest, 'discussing', `Berdiskusi dengan ${DEF[d.host.id].name}`);
        this.setActivity(d.host, 'discussing', `Berdiskusi dengan ${DEF[d.guest.id].name}`);
        d.endAt = this.time + DISCUSS_SECONDS;
        break;
      }
      case 'wait': this.setActivity(a, 'waiting', 'Menunggu di sofa lobby'); break;
      case 'order': {
        const t = this.orderTarget(a.id);
        this.setActivity(a, t.activity, t.text);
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
    if (a.id === 'ceo' && this.planning) {
      this.setActivity(a, 'thinking', 'Menyusun rencana pesanan');
      return;
    }
    this.setActivity(a, 'working', WORK_TEXT[a.id as StaffId]);
    a.timer = 6 + this.rng() * 10;
  }

  private updateDesk(dt: number): void {
    for (const a of this.agents) {
      if (a.mode !== 'desk' || !a.present || a.path.length > 0) continue;
      if (a.id === 'ceo' && this.planning) continue;
      if (a.activity !== 'working' && a.activity !== 'thinking' && a.activity !== 'celebrating') continue;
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
    const idle = this.agents.filter((a) => a.mode === 'desk' && a.present && a.path.length === 0 && (a.activity === 'working' || a.activity === 'thinking')
      && !(a.id === 'ceo' && this.planning));
    const host = idle[Math.floor(this.rng() * idle.length)];
    const mates = host ? idle.filter((a) => a !== host && DEF[a.id].room === DEF[host.id].room) : [];
    const spot = host && this.spotBeside(OFFICE.desk[host.id as StaffId]);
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

  // ---------- pesanan ----------

  private stepKind(step: number): StepKind {
    const n = this.order!.steps.length;
    if (step === 0) return 'intake';
    if (step === 1) return 'briefing';
    if (step === n - 1) return 'handover';
    if (step === n - 2) return 'review';
    return 'work';
  }

  private holdFor(step: number): number {
    return ORDER_HOLD[this.stepKind(step)];
  }

  /** Apakah agent sedang dipakai langkah pesanan yang berjalan (tidak ditunda). */
  private claims(id: AgentId): boolean {
    const o = this.order;
    return !!o && o.stage === 'steps' && !o.paused && o.steps[o.step].agents.includes(id);
  }

  private orderTarget(id: AgentId): Target {
    const o = this.order!;
    const kind = this.stepKind(o.step);
    const title = o.title;
    if (id === 'customer') {
      if (kind === 'intake') return { spot: OFFICE.pesananDesk, activity: 'chatting', text: `Memesan ${title}`, walkText: 'Menuju meja PESANAN' };
      if (kind === 'briefing') return { spot: CUSTOMER_MEETING_SPOT, activity: 'meeting', text: 'Menjelaskan kebutuhan', walkText: 'Menuju Ruang Rapat' };
      return { spot: OFFICE.handoverSpot, activity: 'chatting', text: 'Menerima hasil', walkText: 'Menuju titik serah terima' };
    }
    const sid = id as StaffId;
    switch (kind) {
      case 'intake': return { spot: CEO_ORDER_SPOT, activity: 'chatting', text: 'Menerima pesanan', walkText: 'Menyambut customer' };
      case 'briefing': return {
        spot: MEETING_SPOT[sid], activity: 'meeting',
        text: sid === 'maya' ? 'Menugaskan agent' : `Membahas ${title}`, walkText: 'Menuju Ruang Rapat',
      };
      case 'work': {
        const task = o.tasks[o.step];
        const ai = this.aiStatus.get(sid);
        const spot = OFFICE.desk[sid], walkText = 'Menuju meja';
        if (ai?.status === 'pending') return { spot, activity: 'thinking', text: `Berpikir: ${cut(ai.task, 40)}`, walkText };
        if (ai?.status === 'streaming') return { spot, activity: 'working', text: `Mengetik: ${cut(ai.task, 40)}`, walkText };
        return { spot, activity: 'working', text: task ? `Mengerjakan: ${cut(task, 40)}` : `${WORK_TEXT[sid]} (${title})`, walkText };
      }
      case 'review': return { spot: MEETING_SPOT[sid], activity: 'meeting', text: 'Memeriksa hasil bersama', walkText: 'Menuju Ruang Rapat' };
      case 'handover': return { spot: CEO_HANDOVER_SPOT, activity: 'chatting', text: 'Menyerahkan hasil', walkText: 'Menuju lobby' };
    }
  }

  private customerMode(c: AgentRt): Mode {
    const o = this.order;
    if (!o) return 'absent';
    if (o.stage === 'leaving') return o.leaveLeft > 0 ? c.mode : 'exit';
    if (this.claims('customer')) return 'order';
    return 'wait';
  }

  private updateOrder(dt: number): void {
    const o = this.order;
    if (!o) return;
    const phase = phaseAt(this.clock.minute);
    if (phase === 'departure') { this.cancelOrder(); return; }
    if (o.stage === 'leaving') { o.leaveLeft -= dt; return; }

    const paused = phase === 'break' ? 'istirahat' : phase === 'meeting' ? 'rapat' : null;
    if (paused !== o.paused) {
      o.paused = paused;
      o.holdLeft = this.holdFor(o.step);
      o.spoke = false;
      this.out.push({ type: 'order_step_changed', order: o.id, stepIndex: o.step, paused });
    }
    if (o.paused) return;

    const ready = o.steps[o.step].agents.every((id) => {
      const a = this.rt(id);
      return a.present && a.mode === 'order' && a.path.length === 0;
    });
    if (!ready) return;
    if (!o.spoke) { this.queueOrderLines(); o.spoke = true; }
    o.holdLeft -= dt;
    const waitingForAi = o.gated && this.stepKind(o.step) === 'work' && !o.released.has(o.step);
    if (o.holdLeft <= 0 && !waitingForAi) this.completeStep();
  }

  private queueOrderLines(): void {
    const o = this.order!;
    const title = o.title;
    switch (this.stepKind(o.step)) {
      case 'intake':
        this.speech.push({ agent: 'ceo', line: 'Selamat datang! Ada yang bisa kami bantu?' });
        this.speech.push({ agent: 'customer', line: `Saya mau pesan ${title.charAt(0).toLowerCase()}${title.slice(1)}.` });
        break;
      case 'briefing': this.speech.push({ agent: 'maya', line: 'Tugas sudah saya bagi. Semangat, tim!' }); break;
      case 'handover':
        this.speech.push({ agent: 'ceo', line: 'Ini hasilnya. Terima kasih sudah memesan!' });
        this.speech.push({ agent: 'customer', line: 'Wah, keren sekali! Terima kasih!' });
        break;
    }
  }

  private completeStep(): void {
    const o = this.order!;
    const steps = o.steps;
    if (this.stepKind(o.step) === 'work') {
      for (const id of steps[o.step].agents) {
        const a = this.rt(id);
        a.mode = 'desk';
        this.setActivity(a, 'celebrating', 'Tugas selesai!');
        a.timer = CELEBRATE_SECONDS;
      }
    }
    o.step++;
    if (o.step < steps.length) {
      o.holdLeft = this.holdFor(o.step);
      o.spoke = false;
      this.out.push({ type: 'order_step_changed', order: o.id, stepIndex: o.step, paused: null });
      // yang ikut lagi di langkah baru langsung menuju tempat barunya
      for (const a of this.agents) if (a.mode === 'order' && this.claims(a.id)) this.setMode(a, 'order');
      return;
    }
    o.stage = 'leaving';
    o.leaveLeft = CELEBRATE_SECONDS;
    this.setActivity(this.rt('customer'), 'celebrating', 'Senang dengan hasilnya');
  }

  private finishOrder(cancelled: boolean): void {
    const o = this.order!;
    this.order = null;
    this.aiStatus.clear();
    this.speech = this.speech.filter((s) => s.agent !== 'customer');
    const c = this.rt('customer');
    if (c.present) this.hide(c);
    this.out.push({ type: 'order_finished', order: o.id, cancelled });
  }

  private cancelOrder(): void {
    if (this.order) this.finishOrder(true);
  }

  // ---------- bicara ----------

  private updateSpeech(): void {
    if (this.time - this.lastSpeech < SPEECH_GAP_SECONDS) return;
    while (this.speech.length > 0) {
      const p = this.speech.shift()!;
      if (this.rt(p.agent).present) { this.speakNow(p.agent, p.line); return; }
    }
    const d = this.discussion;
    if (d && d.endAt !== null && d.lines < 2) {
      this.sayRandom(d.lines % 2 === 0 ? d.host.id : d.guest.id);
      d.lines++;
      return;
    }
    const phase = phaseAt(this.clock.minute);
    if ((phase !== 'break' && phase !== 'meeting') || this.time < this.nextGroupTalk) return;
    const group = this.agents.filter((a) => isStaff(a.id) && a.present && a.path.length === 0 && (a.activity === 'chatting' || a.activity === 'meeting'));
    const pool = group.length > 1 ? group.filter((a) => a.id !== this.lastSpeaker) : group;
    if (pool.length === 0) return;
    this.sayRandom(pool[Math.floor(this.rng() * pool.length)].id);
    this.nextGroupTalk = this.time + SPEECH_GAP_SECONDS + this.rng() * 2;
  }

  private sayRandom(id: AgentId): void {
    if (!isStaff(id)) return;
    const ai = this.pickLine?.(id);   // kalimat AI bila ada; selain itu kalimat skrip v1
    if (ai) { this.speakNow(id, ai); return; }
    const lines = CHAT_LINES[id];
    let i = Math.floor(this.rng() * lines.length);
    if (lines[i] === this.lastLine[id]) i = (i + 1) % lines.length;
    this.speakNow(id, lines[i]);
  }

  private speakNow(id: AgentId, line: string): void {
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
    a.text = text;
    this.out.push({ type: 'agent_state_changed', agent: a.id, activity, room, text, path: path.map(copy), snap });
  }
}
