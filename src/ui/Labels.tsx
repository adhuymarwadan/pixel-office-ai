import { useEffect, useRef } from 'react';
import { ROSTER } from '../sim/roster';
import type { AgentId } from '../sim/types';
import type { SceneController } from '../scene/SceneController';

const SHIRT = new Map(ROSTER.map((d) => [d.id, `#${d.shirt.toString(16).padStart(6, '0')}`]));

interface Tag { root: HTMLDivElement; bubble: HTMLDivElement; name: HTMLElement; text: HTMLElement }

/** Papan nama dan balon bicara di atas kepala. Diperbarui tiap frame lewat DOM langsung, tanpa render ulang React. */
export function Labels({ scene }: { scene: SceneController }) {
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = layer.current!;
    const tags = new Map<AgentId, Tag>();
    const make = (id: AgentId): Tag => {
      const root = document.createElement('div');
      root.className = 'nt';
      const bubble = document.createElement('div');
      bubble.className = 'bub';
      const plate = document.createElement('div');
      plate.className = 'pl';
      plate.style.borderLeftColor = SHIRT.get(id) ?? '#888';
      const name = document.createElement('b');
      const text = document.createElement('i');
      plate.append(name, ' ', text);
      root.append(bubble, plate);
      el.append(root);
      return { root, bubble, name, text };
    };
    let raf = 0;
    const draw = () => {
      const seen = new Set<AgentId>();
      for (const l of scene.labels()) {
        seen.add(l.id);
        const t = tags.get(l.id) ?? make(l.id);
        tags.set(l.id, t);
        t.root.style.display = '';
        t.root.style.transform = `translate(${l.x}px, ${l.y}px) translate(-50%, -100%)`;
        if (t.name.textContent !== l.name) t.name.textContent = l.name;
        if (t.text.textContent !== l.text) t.text.textContent = l.text;
        const b = l.bubble ?? '';
        if (t.bubble.textContent !== b) t.bubble.textContent = b;
        t.bubble.style.display = b ? '' : 'none';
      }
      for (const [id, t] of tags) if (!seen.has(id)) t.root.style.display = 'none';
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); el.replaceChildren(); };
  }, [scene]);
  return <div className="labels" ref={layer} />;
}
