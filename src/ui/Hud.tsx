import type { EventSource, Phase } from '../sim/types';
import { formatTime, phaseAt } from '../sim/schedule';
import type { AiInfo } from '../../server/protocol';
import type { CostState } from './store';

const PHASE_LABEL: Record<Phase, string> = {
  arrival: 'Jam datang', work: 'Jam kerja', break: 'Istirahat', meeting: 'Rapat harian', departure: 'Jam pulang',
};

interface Props {
  source: EventSource;
  minute: number;
  paused: boolean;
  pixelated: boolean;
  onPixelatedChange: (on: boolean) => void;
  onPausedChange?: (paused: boolean) => void;
  notice?: string;              // mis. keadaan koneksi ke server (mode AI)
  ai?: { info: AiInfo; cost: CostState | null };   // hanya mode AI
}

const usd = (n: number, digits: number) => `$${n.toFixed(digits).replace('.', ',')}`;

function aiText(ai: NonNullable<Props['ai']>): string | null {
  if (!ai.info.ready) return `AI belum aktif: ${ai.info.reason ?? ''}`.trim();
  if (!ai.cost) return null;
  const meter = `Biaya AI: ${usd(ai.cost.spentUsd, 4)} / ${usd(ai.cost.budgetUsd, 2)}`;
  return ai.cost.stopped ? `${meter} (berhenti: batas tercapai)` : meter;
}

/** Bilah atas: jam, fase, kontrol waktu, dan pilihan tampilan pixel. */
export function Hud({ source, minute, paused, pixelated, onPixelatedChange, onPausedChange, notice, ai }: Props) {
  const aiLine = ai ? aiText(ai) : null;
  const togglePause = () => {
    source.setPaused(!paused);
    onPausedChange?.(!paused);
  };
  return (
    <div className="hud">
      <div>
        <b>Pixel Office AI</b>
        <span className="clk">{formatTime(minute)}</span>
        <span>{PHASE_LABEL[phaseAt(minute)]}</span>
        {paused && <span className="tag">DIJEDA</span>}
        {notice && <span className="tag">{notice}</span>}
        {aiLine && <span className={ai?.cost?.stopped || !ai?.info.ready ? 'tag' : 'mute'}>{aiLine}</span>}
      </div>
      <div>
        <button type="button" onClick={togglePause}>{paused ? 'Lanjut' : 'Jeda'}</button>
        <button type="button" onClick={() => source.jumpTo(720)}>Ke jam istirahat</button>
        <button type="button" onClick={() => source.jumpTo(900)}>Ke jam rapat</button>
        <button type="button" onClick={() => source.restart()}>Mulai ulang</button>
        <label>
          <input type="checkbox" checked={pixelated} onChange={(e) => onPixelatedChange(e.target.checked)} /> Tampilan pixel
        </label>
      </div>
    </div>
  );
}
