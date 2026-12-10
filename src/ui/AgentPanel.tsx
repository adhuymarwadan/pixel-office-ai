import { ROOM_LABELS } from '../sim/map';
import type { AgentDef } from '../sim/roster';
import type { AgentView } from './store';

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

/** Panel info karakter yang diklik. */
export function AgentPanel({ def, state }: { def: AgentDef; state: AgentView }) {
  const absent = state.activity === 'absent';
  return (
    <div className="card panel" style={{ borderLeftColor: hex(def.shirt) }}>
      <h3>{def.name}</h3>
      <p className="mute">{def.title}</p>
      <dl>
        <dt>Ruangan</dt><dd>{absent || !state.room ? '-' : ROOM_LABELS[state.room]}</dd>
        <dt>Aktivitas</dt><dd>{absent ? 'Tidak ada di kantor' : state.text}</dd>
        <dt>Kalimat terakhir</dt><dd>{state.lastSaid ? `"${state.lastSaid}"` : 'Belum berbicara'}</dd>
      </dl>
      <p className="mute small">Klik tempat kosong untuk menutup.</p>
    </div>
  );
}
