import * as THREE from 'three';
import { OFFICE, type OfficeMap } from '../sim/map';
import { CAMERA_DEFAULT, cameraOffset, clampCamera, VIEW_HEIGHT, type CameraState } from './cameraMath';
import { buildOffice } from './office3d';

const PIXEL_SCALE = 3;          // render 1/3 resolusi lalu diperbesar tanpa penghalusan
const CAMERA_DISTANCE = 80;
const DRAG_DEG_PER_PX = { az: 0.29, el: 0.23 };  // sama dengan prototipe (0.005 dan 0.004 radian)

/** Adegan 3D: kamera ortografis miring, render pixel, model kantor. Hanya membaca, tidak menjalankan simulasi. */
export class SceneController {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  private readonly target: THREE.Vector3;
  private cam: CameraState = { ...CAMERA_DEFAULT };
  private pixelated = true;
  private size = { w: 0, h: 0 };
  private drag: { x: number; y: number } | null = null;
  protected time = 0;

  constructor(private readonly canvas: HTMLCanvasElement, map: OfficeMap = OFFICE) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
    this.scene.background = new THREE.Color(0xf3eee3);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a9a, 2.4));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(map.width / 2 + 12, 30, map.depth / 2 + 16);
    sun.target.position.set(map.width / 2, 0, map.depth / 2);
    this.scene.add(sun, sun.target);
    this.scene.add(buildOffice(map));
    this.target = new THREE.Vector3(map.width / 2, 0.6, map.depth / 2);

    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.resize();
  }

  setPixelated(on: boolean): void {
    this.pixelated = on;
    this.resize();
  }

  resetCamera(): void {
    this.cam = { ...CAMERA_DEFAULT };
    this.updateCamera();
  }

  frame(dtSeconds: number): void {
    this.time += dtSeconds;
    if (this.canvas.clientWidth !== this.size.w || this.canvas.clientHeight !== this.size.h) this.resize();
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointercancel', this.onUp);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const mt of mats) mt.dispose();
    });
    this.renderer.dispose();
  }

  private resize(): void {
    const w = Math.max(1, this.canvas.clientWidth);
    const h = Math.max(1, this.canvas.clientHeight);
    this.size = { w: this.canvas.clientWidth, h: this.canvas.clientHeight };
    if (this.pixelated) {
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(Math.max(1, Math.floor(w / PIXEL_SCALE)), Math.max(1, Math.floor(h / PIXEL_SCALE)), false);
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(w, h, false);
    }
    this.canvas.style.imageRendering = this.pixelated ? 'pixelated' : 'auto';
    this.updateCamera();
  }

  private updateCamera(): void {
    const aspect = Math.max(1, this.size.w) / Math.max(1, this.size.h);
    const vh = VIEW_HEIGHT / this.cam.zoom;
    const vw = vh * aspect;
    this.camera.left = -vw / 2;
    this.camera.right = vw / 2;
    this.camera.top = vh / 2;
    this.camera.bottom = -vh / 2;
    this.camera.updateProjectionMatrix();
    const o = cameraOffset(this.cam, CAMERA_DISTANCE);
    this.camera.position.set(this.target.x + o.x, this.target.y + o.y, this.target.z + o.z);
    this.camera.lookAt(this.target);
  }

  private readonly onDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.drag = { x: e.clientX, y: e.clientY };
    this.canvas.setPointerCapture(e.pointerId);
  };

  private readonly onMove = (e: PointerEvent): void => {
    if (!this.drag) return;
    const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
    this.drag = { x: e.clientX, y: e.clientY };
    this.cam = clampCamera({
      azimuthDeg: this.cam.azimuthDeg - dx * DRAG_DEG_PER_PX.az,
      elevationDeg: this.cam.elevationDeg + dy * DRAG_DEG_PER_PX.el,
      zoom: this.cam.zoom,
    });
    this.updateCamera();
  };

  private readonly onUp = (): void => {
    this.drag = null;
  };

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.cam = clampCamera({ ...this.cam, zoom: this.cam.zoom * Math.exp(-e.deltaY * 0.001) });
    this.updateCamera();
  };
}
