// Titik masuk sementara (Task 7 sampai 9): adegan 3D tersambung ke simulasi, label sederhana, dan
// beberapa kontrol untuk pemeriksaan. UI lengkap (HUD, panel, pesanan) dipasang di Task 10.
import { formatTime } from './sim/schedule';
import { LocalSimSource } from './sim/LocalSimSource';
import { SceneController } from './scene/SceneController';

const root = document.getElementById('root')!;
const canvas = document.createElement('canvas');
canvas.className = 'scene';
root.append(canvas);

try {
  const scene = new SceneController(canvas);
  const source = new LocalSimSource();

  const bar = document.createElement('div');
  bar.className = 'temp-bar';
  bar.innerHTML =
    '<b class="clock">08:00</b>' +
    '<label><input type="checkbox" checked> Tampilan pixel</label>' +
    '<button type="button" data-jump="720">Ke jam istirahat</button>' +
    '<button type="button" data-jump="900">Ke jam rapat</button>' +
    '<button type="button" data-act="camera">Atur ulang kamera</button>' +
    '<span class="picked"></span>';
  root.append(bar);
  const clock = bar.querySelector('.clock')!;
  const picked = bar.querySelector('.picked')!;
  bar.querySelector('input')!.addEventListener('change', (e) => scene.setPixelated((e.target as HTMLInputElement).checked));
  bar.querySelectorAll<HTMLButtonElement>('[data-jump]').forEach((b) => b.addEventListener('click', () => source.jumpTo(Number(b.dataset.jump))));
  bar.querySelector('[data-act=camera]')!.addEventListener('click', () => scene.resetCamera());

  const layer = document.createElement('div');
  layer.className = 'temp-labels';
  root.append(layer);

  source.subscribe((e) => {
    scene.handleEvent(e);
    if (e.type === 'clock_tick') clock.textContent = formatTime(e.minute);
  });
  scene.onPick((id) => {
    picked.textContent = id ? `Dipilih: ${scene.labels().find((l) => l.id === id)?.name ?? id}` : '';
  });
  source.start();

  let last = performance.now();
  const loop = (now: number) => {
    scene.frame((now - last) / 1000);
    last = now;
    layer.innerHTML = scene.labels().map((l) =>
      `<div class="tl" style="left:${l.x}px;top:${l.y}px">` +
      (l.bubble ? `<div class="tb">${l.bubble}</div>` : '') +
      `<div class="tn"><b>${l.name}</b> ${l.text}</div></div>`).join('');
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
} catch {
  root.textContent = 'Peramban ini tidak mendukung WebGL, jadi kantor 3D tidak bisa tampil.';
}
