import { useEffect, useRef, useState } from 'react';
import { WebSocketSource, type SourceStatus } from '../net/WebSocketSource';
import { LocalSimSource } from '../sim/LocalSimSource';
import { ROSTER } from '../sim/roster';
import type { AcceptCheck, EventSource, OrderId } from '../sim/types';
import { SceneController } from '../scene/SceneController';
import { AgentPanel } from './AgentPanel';
import { ChatPanel } from './ChatPanel';
import { Hud } from './Hud';
import { Labels } from './Labels';
import { OrderCard } from './OrderCard';
import { OrderControls } from './OrderControls';
import { initialState, reduce, type UiState } from './store';

interface World { source: EventSource; scene: SceneController }

const AI_MODE = import.meta.env.MODE === 'ai';
const wsUrl = () => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;

/** Kantor 3D dengan HUD, panel info, dan kontrol pesanan. */
export function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [world, setWorld] = useState<World | null>(null);
  const [failed, setFailed] = useState(false);
  const [ui, setUi] = useState<UiState>(initialState);
  const [check, setCheck] = useState<AcceptCheck>({ ok: true });
  const [paused, setPaused] = useState(false);
  const [pixelated, setPixelated] = useState(true);
  const [net, setNet] = useState<{ status: SourceStatus; everConnected: boolean } | null>(null);

  useEffect(() => {
    let scene: SceneController;
    try {
      scene = new SceneController(canvas.current!);
    } catch {
      setFailed(true);
      return;
    }
    const source: EventSource = AI_MODE ? new WebSocketSource(wsUrl()) : new LocalSimSource();
    let offStatus = () => {};
    if (source instanceof WebSocketSource) {
      let connected = false, ever = false;
      offStatus = source.onStatus((st) => {
        // tersambung (lagi): kosongkan UI, snapshot dari server menyusul
        if (st.connected && !connected) setUi((u) => ({ ...initialState, selected: u.selected }));
        connected = st.connected;
        ever ||= st.connected;
        setNet({ status: st, everConnected: ever });
        setPaused(st.paused);
        setCheck(st.canAccept);
      });
    }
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
      offStatus();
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
  const notice = net && !net.status.connected
    ? (net.everConnected ? 'Terputus dari server, menyambung lagi…' : 'Menyambung ke server…')
    : undefined;

  return (
    <>
      <canvas className="scene" ref={canvas} />
      {failed && <div className="fallback">Peramban ini tidak mendukung WebGL, jadi kantor 3D tidak bisa tampil.</div>}
      {world && (
        <>
          <Labels scene={world.scene} />
          <Hud source={world.source} minute={ui.minute} paused={paused} pixelated={pixelated}
            onPixelatedChange={setPixelated} onPausedChange={setPaused} notice={notice}
            ai={net?.status.connected ? { info: net.status.ai, cost: ui.cost } : undefined} />
          {world.source instanceof WebSocketSource ? (
            <div className="orders ai">
              {ui.order && <OrderCard order={ui.order} />}
              <ChatPanel messages={ui.chat} check={check} onSend={(t) => (world.source as WebSocketSource).sendChat(t)} />
            </div>
          ) : (
            <OrderControls check={check} order={ui.order} onAccept={accept} />
          )}
          {def && <AgentPanel def={def} state={ui.agents[def.id]} />}
          <div className="foot">Seret untuk memutar kamera, roda mouse untuk zoom, klik karakter untuk melihat info.</div>
        </>
      )}
    </>
  );
}
