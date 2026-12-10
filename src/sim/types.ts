export type AgentId = 'ceo'|'maya'|'alex'|'rina'|'bima'|'raka'|'sarah'|'laras'|'michael'|'david'|'customer';
export type RoomId = 'tech'|'design'|'research'|'management'|'meeting'|'lounge'|'lobby';
export type Phase = 'arrival'|'work'|'break'|'meeting'|'departure';
export type Activity = 'absent'|'walking'|'working'|'thinking'|'discussing'|'chatting'|'meeting'|'waiting'|'celebrating';
export type OrderId = 'website'|'apk'|'design';
export type StaffId = Exclude<AgentId, 'customer'>;
export type SpecialistId = 'alex'|'rina'|'bima'|'raka'|'sarah'|'laras'|'michael'|'david';
export interface PlanStep { agent: SpecialistId; task: string }
export interface OrderPlan { id: string; title: string; steps: PlanStep[] }   // 1..6 langkah
export type AiStatus = 'pending' | 'streaming' | null;
export interface Attachment { resultId: string; title: string; preview: 'html' | 'svg' | null }
export interface Vec2 { x: number; z: number }            // satuan sel grid, sel (i,j) berpusat di (i+0.5, j+0.5)
export type SimEvent =
  | { type: 'clock_tick'; minute: number; phase: Phase }  // hanya saat menit bulat berganti
  | { type: 'agent_state_changed'; agent: AgentId; activity: Activity; room: RoomId | null; text: string; path: Vec2[]; snap: boolean }
  | { type: 'agent_said'; agent: AgentId; line: string }
  | { type: 'order_started'; order: string; title: string; steps: string[] }
  | { type: 'order_step_changed'; order: string; stepIndex: number; paused: 'istirahat' | 'rapat' | null }
  | { type: 'order_finished'; order: string; cancelled: boolean }
  | { type: 'chat_message'; id: string; from: AgentId | 'user'; text: string; attachments: Attachment[] }
  | { type: 'result_ready'; agent: SpecialistId; order: string; stepIndex: number; summary: string; resultId: string }
  | { type: 'cost_updated'; spentUsd: number; todayUsd: number; budgetUsd: number; stopped: boolean };
export type AcceptCheck = { ok: true } | { ok: false; reason: string };  // reason berbahasa Indonesia
export interface EventSource {
  subscribe(fn: (e: SimEvent) => void): () => void;
  start(): void; stop(): void;
  setPaused(p: boolean): void; readonly paused: boolean;
  jumpTo(minute: number): void; restart(): void;
  acceptOrder(id: OrderId): void; canAcceptOrder(): AcceptCheck;
}
