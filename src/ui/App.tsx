import { useEffect, useRef, useState } from 'react';
import { LocalSimSource } from '../sim/LocalSimSource';
import { ROSTER } from '../sim/roster';
import type { AcceptCheck, OrderId } from '../sim/types';
import { SceneController } from '../scene/SceneController';
import { AgentPanel } from './AgentPanel';
import { Hud } from './Hud';
import { Labels } from './Labels';
import { OrderControls } from './OrderControls';
import { initialState, reduce, type UiState } from './store';

interface World { source: LocalSimSource; scene: SceneController }

/** Kantor 3D dengan HUD, panel info, dan kontrol pesanan. */
export function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [world, setWorld] = useState<World | null>(null);
  const [failed, setFailed] = useState(false);
  const [ui, setUi] = useState<UiState>(initialState);
  const [check, setCheck] = useState<AcceptCheck>({ ok: true });
  const [paused, setPaused] = useState(false);
  const [pixelated, setPixelated] = useState(true);

  useEffect(() => {
    let scene: SceneController;
    try {
      scene = new SceneController(canvas.current!);
    } catch {
      setFailed(true);
      return;
    }
    const source = new LocalSimSource();
    const off = source.subscribe((e) => {
      scene.handleEvent(e);
      setUi((s) => reduce(s, e));
      if (e.type === 'clock_tick' || e.type.startsWith('order_')) setCheck(source.canAcceptOrder());
    });
    scene.onPick((id) => setUi((s) => ({ ...s, selected: id })));
    setCheck(source.canAcceptOrder());
    source.start();
    let last = performance.now();
    let raf = requestAnimationFrame(function loop(now) {
      scene.frame(source.paused ? 0 : (now - last) / 1000);
      last = now;
      raf = requestAnimationFrame(loop);
    });
    setWorld({ source, scene });
    return () => {
      cancelAnimationFrame(raf);
      off();
      source.stop();
      scene.dispose();
      setWorld(null);
    };
  }, []);

  useEffect(() => { world?.scene.setPixelated(pixelated); }, [world, pixelated]);

  const accept = (id: OrderId) => {
    if (!world) return;
    world.source.acceptOrder(id);
    setCheck(world.source.canAcceptOrder());
  };
  const def = ui.selected ? ROSTER.find((d) => d.id === ui.selected) : undefined;

  return (
    <>
      <canvas className="scene" ref={canvas} />
      {failed && <div className="fallback">Peramban ini tidak mendukung WebGL, jadi kantor 3D tidak bisa tampil.</div>}
      {world && (
        <>
          <Labels scene={world.scene} />
          <Hud source={world.source} minute={ui.minute} paused={paused} pixelated={pixelated}
            onPixelatedChange={setPixelated} onPausedChange={setPaused} />
          <OrderControls check={check} order={ui.order} onAccept={accept} />
          {def && <AgentPanel def={def} state={ui.agents[def.id]} />}
          <div className="foot">Seret untuk memutar kamera, roda mouse untuk zoom, klik karakter untuk melihat info.</div>
        </>
      )}
    </>
  );
}
