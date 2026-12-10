// Titik masuk sementara (Task 7): hanya adegan 3D dan dua kontrol. UI lengkap dipasang di Task 10.
import { SceneController } from './scene/SceneController';

const root = document.getElementById('root')!;
const canvas = document.createElement('canvas');
canvas.className = 'scene';
root.append(canvas);

try {
  const scene = new SceneController(canvas);

  const bar = document.createElement('div');
  bar.className = 'temp-bar';
  bar.innerHTML = '<label><input type="checkbox" checked> Tampilan pixel</label> <button type="button">Atur ulang kamera</button>';
  root.append(bar);
  bar.querySelector('input')!.addEventListener('change', (e) => scene.setPixelated((e.target as HTMLInputElement).checked));
  bar.querySelector('button')!.addEventListener('click', () => scene.resetCamera());

  let last = performance.now();
  const loop = (now: number) => {
    scene.frame((now - last) / 1000);
    last = now;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
} catch {
  root.textContent = 'Peramban ini tidak mendukung WebGL, jadi kantor 3D tidak bisa tampil.';
}
