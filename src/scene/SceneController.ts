import * as THREE from 'three';
import { MAX_DT } from '../sim/engine';
import { OFFICE, type OfficeMap } from '../sim/map';
import { ROSTER } from '../sim/roster';
import type { Activity, AgentId, SimEvent, Vec2 } from '../sim/types';
import { CAMERA_DEFAULT, cameraOffset, clampCamera, viewHeight, type CameraState } from './cameraMath';
import { applyPose, buildCharacter } from './character';
import { BUBBLE_SECONDS, clockJumped, type LabelInfo } from './labels';
import { stepWalker, yawDelta, type Walker } from './motion';
import { buildOffice, disposeTree } from './office3d';
import { poseFor, shownActivity, sofaPose, sofaSeat } from './pose';

const PIXEL_SCALE = 3;          // render 1/3 resolusi lalu diperbesar tanpa penghalusan
const CAMERA_DISTANCE = 80;
const DRAG_DEG_PER_PX = { az: 0.29, el: 0.23 };  // sama dengan prototipe (0.005 dan 0.004 radian)
const CLICK_SLOP_PX = 5;        // geser lebih dari ini = putar kamera, bukan klik
const TURN_RATE = 10;           // kecepatan memutar badan ke arah tujuan
const LABEL_HEIGHT = 2.0;       // tinggi papan nama di atas lantai (sel)

interface CharState {
  id: AgentId;
  name: string;
  group: THREE.Group;
  walker: Walker;
  yaw: number;                  // yaw yang tampil (dihaluskan)
  activity: Activity;
  text: string;
  bubble: string;
  bubbleLeft: number;
  phase: number;                // geser waktu animasi agar tidak serempak
}

/** Adegan 3D: kamera ortografis miring, render pixel, kantor, dan karakter. Hanya membaca event, tidak menjalankan simulasi. */
export class SceneController {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  private readonly target: THREE.Vector3;
  private readonly chars = new Map<AgentId, CharState>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly meetingCenter: Vec2;
  private readonly loungeCenter: Vec2;
  private cam: CameraState = { ...CAMERA_DEFAULT };
  private pixelated = true;
  private size = { w: 0, h: 0 };
  private drag: { x: number; y: number; moved: number } | null = null;
  private pickCb: ((id: AgentId | null) => void) | null = null;
  private time = 0;
  private minute: number | null = null;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly map: OfficeMap = OFFICE) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
    this.scene.background = new THREE.Color(0xf3eee3);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a9a, 2.4));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(map.width / 2 + 12, 30, map.depth / 2 + 16);
    sun.target.position.set(map.width / 2, 0, map.depth / 2);
    this.scene.add(sun, sun.target);
    this.scene.add(buildOffice(map));
    this.target = new THREE.Vector3(map.width / 2, 0.6, map.depth / 2);

    const table = map.furniture.find((f) => f.kind === 'meetingTable');
    this.meetingCenter = table ? { x: table.x + table.w / 2, z: table.z + table.d / 2 } : map.meetingSeats[0];
    this.loungeCenter = {
      x: map.loungeSpots.reduce((s, p) => s + p.x, 0) / map.loungeSpots.length,
      z: map.loungeSpots.reduce((s, p) => s + p.z, 0) / map.loungeSpots.length,
    };

    ROSTER.forEach((def, i) => {
      const group = buildCharacter(def);
      group.visible = false;
      this.scene.add(group);
      this.chars.set(def.id, {
        id: def.id, name: def.name, group, walker: { pos: { ...map.entrance }, yaw: 0, path: [] }, yaw: 0,
        activity: 'absent', text: '', bubble: '', bubbleLeft: 0, phase: i * 1.3,
      });
    });

    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onCancel);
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

  /** Terima event simulasi: atur jalur, aktivitas, teks papan, dan balon bicara. */
  handleEvent(e: SimEvent): void {
    if (e.type === 'clock_tick') {
      // setelah lompat jam, balon dari waktu sebelumnya tidak ikut terbawa
      if (clockJumped(this.minute, e.minute)) for (const c of this.chars.values()) c.bubbleLeft = 0;
      this.minute = e.minute;
      return;
    }
    if (e.type === 'agent_said') {
      const c = this.chars.get(e.agent);
      if (c) { c.bubble = e.line; c.bubbleLeft = BUBBLE_SECONDS; }
      return;
    }
    if (e.type !== 'agent_state_changed') return;
    const c = this.chars.get(e.agent);
    if (!c) return;
    c.activity = e.activity;
    c.text = e.text;
    if (e.activity === 'absent') {
      c.group.visible = false;
      c.walker = { ...c.walker, path: [] };
      c.bubbleLeft = 0;
      return;
    }
    c.group.visible = true;
    if (e.snap && e.path.length > 0) {
      const p = e.path[e.path.length - 1];
      c.walker = { ...c.walker, pos: { x: p.x, z: p.z }, path: [] };
    } else if (e.path.length > 0) {
      c.walker = { ...c.walker, path: e.path.map((p) => ({ x: p.x, z: p.z })) };
    }
  }

  /** Klik karakter memanggil cb(id); klik tempat kosong memanggil cb(null). */
  onPick(cb: (id: AgentId | null) => void): void {
    this.pickCb = cb;
  }

  /** Papan nama dan balon untuk karakter yang tampil, dalam piksel relatif kanvas. */
  labels(): LabelInfo[] {
    const out: LabelInfo[] = [];
    const v = new THREE.Vector3();
    for (const c of this.chars.values()) {
      if (!c.group.visible) continue;
      v.set(c.walker.pos.x, LABEL_HEIGHT, c.walker.pos.z).project(this.camera);
      const info: LabelInfo = {
        id: c.id, name: c.name, text: c.text,
        x: ((v.x + 1) / 2) * this.size.w,
        y: ((1 - v.y) / 2) * this.size.h,
      };
      if (c.bubbleLeft > 0) info.bubble = c.bubble;
      out.push(info);
    }
    return out;
  }

  /** Satu frame. Saat jeda, pemanggil mengirim dt = 0 sehingga semua diam. */
  frame(dtSeconds: number): void {
    const dt = Math.min(Math.max(dtSeconds, 0), MAX_DT);
    this.time += dt;
    if (this.canvas.clientWidth !== this.size.w || this.canvas.clientHeight !== this.size.h) this.resize();
    for (const c of this.chars.values()) {
      if (!c.group.visible) continue;
      c.walker = stepWalker(c.walker, dt);
      const walking = c.walker.path.length > 0;
      const sofa = sofaSeat(c.activity, walking, c.walker.pos, this.map.lobbySofa);
      const want = walking ? c.walker.yaw : sofa ? Math.PI : this.idleYaw(c);   // sandaran sofa lobby di sisi +z
      c.yaw += yawDelta(c.yaw, want) * Math.min(1, dt * TURN_RATE);
      c.bubbleLeft = Math.max(0, c.bubbleLeft - dt);
      const t = this.time + c.phase;
      const activity = shownActivity(c.activity, walking, this.onMeetingSeat(c.walker.pos));
      applyPose(c.group, sofa ? sofaPose(t) : poseFor(activity, c.id, t));
      const at = sofa ?? c.walker.pos;
      c.group.position.x = at.x;
      c.group.position.z = at.z;
      c.group.rotation.y = c.yaw;
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointercancel', this.onCancel);
    this.canvas.removeEventListener('wheel', this.onWheel);
    disposeTree(this.scene);
    this.renderer.dispose();
  }

  // ---------- arah hadap saat diam ----------

  private idleYaw(c: CharState): number {
    const face = (p: Vec2) => Math.atan2(p.x - c.walker.pos.x, p.z - c.walker.pos.z);
    switch (c.activity) {
      case 'working':
      case 'thinking':
        return Math.PI;                      // meja ada di belakang kursi (arah -z)
      case 'meeting':
        return face(this.meetingCenter);
      case 'chatting':
      case 'discussing': {
        const mate = this.nearestPeer(c);
        if (mate) return face(mate);
        return c.activity === 'chatting' && this.inLounge(c.walker.pos) ? face(this.loungeCenter) : c.yaw;
      }
      default:
        return c.yaw;
    }
  }

  /** Karakter lain terdekat (≤ 3 sel) yang sedang mengobrol atau berdiskusi. */
  private nearestPeer(c: CharState): Vec2 | null {
    let best: Vec2 | null = null;
    let bestD = 3;
    for (const o of this.chars.values()) {
      if (o === c || !o.group.visible || o.walker.path.length > 0) continue;
      if (o.activity !== 'chatting' && o.activity !== 'discussing') continue;
      const d = Math.hypot(o.walker.pos.x - c.walker.pos.x, o.walker.pos.z - c.walker.pos.z);
      if (d < bestD) { bestD = d; best = o.walker.pos; }
    }
    return best;
  }

  private onMeetingSeat(p: Vec2): boolean {
    return this.map.meetingSeats.some((s) => Math.abs(s.x - p.x) < 0.1 && Math.abs(s.z - p.z) < 0.1);
  }

  private inLounge(p: Vec2): boolean {
    const r = this.map.rooms.lounge;
    return p.x >= r.x0 && p.x < r.x1 + 1 && p.z >= r.z0 && p.z < r.z1 + 1;
  }

  // ---------- kamera dan masukan ----------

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
    const vh = viewHeight(aspect, this.cam.zoom);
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

  private pick(clientX: number, clientY: number): void {
    if (!this.pickCb) return;
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const groups = [...this.chars.values()].filter((c) => c.group.visible).map((c) => c.group);
    for (const hit of this.raycaster.intersectObjects(groups, true)) {
      if (!(hit.object instanceof THREE.Mesh)) continue;
      for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) {
        if (o.userData.agent) { this.pickCb(o.userData.agent as AgentId); return; }
      }
    }
    this.pickCb(null);
  }

  private readonly onDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.drag = { x: e.clientX, y: e.clientY, moved: 0 };
    this.canvas.setPointerCapture(e.pointerId);
  };

  private readonly onMove = (e: PointerEvent): void => {
    if (!this.drag) return;
    const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
    this.drag = { x: e.clientX, y: e.clientY, moved: this.drag.moved + Math.abs(dx) + Math.abs(dy) };
    this.cam = clampCamera({
      azimuthDeg: this.cam.azimuthDeg - dx * DRAG_DEG_PER_PX.az,
      elevationDeg: this.cam.elevationDeg + dy * DRAG_DEG_PER_PX.el,
      zoom: this.cam.zoom,
    });
    this.updateCamera();
  };

  private readonly onUp = (e: PointerEvent): void => {
    const d = this.drag;
    this.drag = null;
    if (d && d.moved <= CLICK_SLOP_PX) this.pick(e.clientX, e.clientY);
  };

  private readonly onCancel = (): void => {
    this.drag = null;
  };

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.cam = clampCamera({ ...this.cam, zoom: this.cam.zoom * Math.exp(-e.deltaY * 0.001) });
    this.updateCamera();
  };
}
