import type { AgentId } from '../sim/types';

/** Lama balon bicara tampil (detik). */
export const BUBBLE_SECONDS = 3;

/** Papan nama dan balon bicara satu karakter. x, y = piksel layar (relatif kanvas) di atas kepala. */
export interface LabelInfo { id: AgentId; x: number; y: number; name: string; text: string; bubble?: string }
