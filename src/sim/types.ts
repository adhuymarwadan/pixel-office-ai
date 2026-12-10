export type AgentId = 'ceo'|'maya'|'alex'|'rina'|'bima'|'raka'|'sarah'|'laras'|'michael'|'david'|'customer';
export type RoomId = 'tech'|'design'|'research'|'management'|'meeting'|'lounge'|'lobby';
export type Phase = 'arrival'|'work'|'break'|'meeting'|'departure';
export type Activity = 'absent'|'walking'|'working'|'thinking'|'discussing'|'chatting'|'meeting'|'waiting'|'celebrating';
export type OrderId = 'website'|'apk'|'design';
export interface Vec2 { x: number; z: number }            // satuan sel grid, sel (i,j) berpusat di (i+0.5, j+0.5)
export type SimEvent =
  | { type: 'clock_tick'; minute: number; phase: Phase }  // hanya saat menit bulat berganti
  | { type: 'agent_state_changed'; agent: AgentId; activity: Activity; room: RoomId | null; text: string; path: Vec2[]; snap: boolean }
  | { type: 'agent_said'; agent: AgentId; line: string }
  | { type: 'order_started'; order: OrderId; title: string; steps: string[] }
  | { type: 'order_step_changed'; order: OrderId; stepIndex: number; paused: 'istirahat' | 'rapat' | null }
  | { type: 'order_finished'; order: OrderId; cancelled: boolean };
export type AcceptCheck = { ok: true } | { ok: false; reason: string };  // reason berbahasa Indonesia
export interface EventSource {
  subscribe(fn: (e: SimEvent) => void): () => void;
  start(): void; stop(): void;
  setPaused(p: boolean): void; readonly paused: boolean;
  jumpTo(minute: number): void; restart(): void;
  acceptOrder(id: OrderId): void; canAcceptOrder(): AcceptCheck;
}
