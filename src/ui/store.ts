import { ROSTER } from '../sim/roster';
import type { Activity, AgentId, Phase, RoomId, SimEvent } from '../sim/types';

export interface ActiveOrder { id: string; title: string; steps: { label: string; done: boolean }[]; current: number; paused: 'istirahat' | 'rapat' | null }
export interface AgentView { activity: Activity; text: string; room: RoomId | null; lastSaid?: string }
export interface UiState {
  minute: number; phase: Phase;
  agents: Record<AgentId, AgentView>;
  order: ActiveOrder | null; selected: AgentId | null;
}

export const initialState: UiState = {
  minute: 480,
  phase: 'arrival',
  agents: Object.fromEntries(ROSTER.map((d) => [d.id, { activity: 'absent', text: '', room: null }])) as Record<AgentId, AgentView>,
  order: null,
  selected: null,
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
    default:
      return s;
  }
}
