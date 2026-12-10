import { ROSTER } from '../sim/roster';
import type { Activity, AgentId, Phase, RoomId, SimEvent } from '../sim/types';

export interface ActiveOrder { id: string; title: string; steps: { label: string; done: boolean }[]; current: number; paused: 'istirahat' | 'rapat' | null }
export type CostState = Omit<Extract<SimEvent, { type: 'cost_updated' }>, 'type'>;
export type ChatMsg = Extract<SimEvent, { type: 'chat_message' }>;
export interface AgentView {
  activity: Activity; text: string; room: RoomId | null; lastSaid?: string;
  lastResult?: { resultId: string; summary: string };
}
export interface UiState {
  minute: number; phase: Phase;
  agents: Record<AgentId, AgentView>;
  order: ActiveOrder | null; selected: AgentId | null;
  chat: ChatMsg[];
  cost: CostState | null;
}

const CHAT_LIMIT = 50;

export const initialState: UiState = {
  minute: 480,
  phase: 'arrival',
  agents: Object.fromEntries(ROSTER.map((d) => [d.id, { activity: 'absent', text: '', room: null }])) as Record<AgentId, AgentView>,
  order: null,
  selected: null,
  chat: [],
  cost: null,
};

/** Terapkan satu event simulasi ke keadaan UI. Tidak mengubah s. */
export function reduce(s: UiState, e: SimEvent): UiState {
  switch (e.type) {
    case 'clock_tick':
      return { ...s, minute: e.minute, phase: e.phase };
    case 'agent_state_changed':
      return { ...s, agents: { ...s.agents, [e.agent]: { ...s.agents[e.agent], activity: e.activity, text: e.text, room: e.room } } };
    case 'agent_said':
      return { ...s, agents: { ...s.agents, [e.agent]: { ...s.agents[e.agent], lastSaid: e.line } } };
    case 'order_started':
      return { ...s, order: { id: e.order, title: e.title, current: 0, paused: null, steps: e.steps.map((label) => ({ label, done: false })) } };
    case 'order_step_changed':
      if (!s.order || s.order.id !== e.order) return s;
      return {
        ...s,
        order: { ...s.order, current: e.stepIndex, paused: e.paused, steps: s.order.steps.map((st, i) => ({ ...st, done: i < e.stepIndex })) },
      };
    case 'order_finished':
      return { ...s, order: null };
    case 'cost_updated':
      return { ...s, cost: { spentUsd: e.spentUsd, todayUsd: e.todayUsd, budgetUsd: e.budgetUsd, stopped: e.stopped } };
    case 'result_ready':
      return { ...s, agents: { ...s.agents, [e.agent]: { ...s.agents[e.agent], lastResult: { resultId: e.resultId, summary: e.summary } } } };
    case 'chat_message':
      if (s.chat.some((m) => m.id === e.id)) return s;
      return { ...s, chat: [...s.chat, e].slice(-CHAT_LIMIT) };
    default:
      return s;
  }
}
