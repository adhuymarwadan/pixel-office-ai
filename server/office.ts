import { SimEngine } from '../src/sim/engine';
import type { AcceptCheck, AgentId, AiStatus, Attachment, OrderPlan, SimEvent, StaffId } from '../src/sim/types';
import type { AiInfo, ClientCmd, ServerMsg } from './protocol';

type ChatEvent = Extract<SimEvent, { type: 'chat_message' }>;
type CostEvent = Extract<SimEvent, { type: 'cost_updated' }>;
type ResultEvent = Extract<SimEvent, { type: 'result_ready' }>;
const CHAT_HISTORY = 50;

/** Kantor yang berjalan di server: membungkus SimEngine, menyiarkan event, dan menyimpan riwayat chat. */
export class Office {
  private readonly listeners = new Set<(events: SimEvent[]) => void>();
  private readonly chat: ChatEvent[] = [];
  private chatCount = 0;
  private cost: CostEvent | null = null;
  private chatHandler: ((text: string) => void) | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly engine: SimEngine = new SimEngine()) {}

  subscribe(fn: (events: SimEvent[]) => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  step(dt: number): void {
    this.emit(this.engine.advance(dt));
  }

  start(intervalMs = 50): void {
    if (this.timer) return;
    let last = performance.now();
    this.timer = setInterval(() => {
      const now = performance.now();
      this.step((now - last) / 1000);
      last = now;
    }, intervalMs);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  command(c: ClientCmd): void {
    switch (c.cmd) {
      case 'pause': this.engine.setPaused(c.value); return;
      case 'jump': this.emit(this.engine.jumpTo(c.minute)); return;
      case 'restart': this.emit(this.engine.restart()); return;
      case 'order': this.emit(this.engine.acceptOrder(c.id)); return;
      case 'chat':
        this.addChat('user', c.text);
        this.chatHandler?.(c.text);
        return;
    }
  }

  onChat(fn: (text: string) => void): void {
    this.chatHandler = fn;
  }

  status(ai: AiInfo): ServerMsg {
    return { kind: 'status', paused: this.engine.clock.paused, canAccept: this.engine.canAcceptOrder(), ai };
  }

  snapshot(): SimEvent[] {
    return [...this.engine.snapshot(), ...(this.cost ? [this.cost] : []), ...this.chat];
  }

  addChat(from: AgentId | 'user', text: string, attachments: Attachment[] = []): void {
    const msg: ChatEvent = { type: 'chat_message', id: `c${++this.chatCount}`, from, text, attachments };
    this.chat.push(msg);
    if (this.chat.length > CHAT_HISTORY) this.chat.shift();
    this.emit([msg]);
  }

  /** Meter biaya AI terbaru; disiarkan dan dikirim ke browser yang baru tersambung. */
  setCost(state: Omit<CostEvent, 'type'>): void {
    this.cost = { type: 'cost_updated', ...state };
    this.emit([this.cost]);
  }

  canAcceptOrder(): AcceptCheck {
    return this.engine.canAcceptOrder();
  }

  acceptPlan(plan: OrderPlan, opts: { gated: boolean }): boolean {
    const out = this.engine.acceptPlan(plan, opts);
    this.emit(out);
    return out.length > 0;
  }

  releaseStep(stepIndex: number): void {
    this.engine.releaseStep(stepIndex);
  }

  setPlanning(on: boolean): void {
    this.emit(this.engine.setPlanning(on));
  }

  setAiStatus(agent: StaffId, status: AiStatus, task: string): void {
    this.emit(this.engine.setAiStatus(agent, status, task));
  }

  resultReady(e: Omit<ResultEvent, 'type'>): void {
    this.emit([{ type: 'result_ready', ...e }]);
  }

  say(agent: AgentId, line: string): void {
    this.engine.say(agent, line);
  }

  private emit(events: SimEvent[]): void {
    if (events.length === 0) return;
    for (const fn of [...this.listeners]) fn(events);
  }
}
