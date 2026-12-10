export interface CameraState { azimuthDeg: number; elevationDeg: number; zoom: number }

/** Nilai awal mengikuti prototipe (docs/design-ref/spike3d.html). */
export const CAMERA_DEFAULT: CameraState = { azimuthDeg: 56, elevationDeg: 34, zoom: 1.2 };
/** Azimut 0 = kamera di depan (+z), 90 = di kanan (+x). Di luar [0, 90] kamera melihat dari balik dinding. */
export const AZIMUTH_RANGE: [number, number] = [21, 89];
export const ELEVATION_RANGE: [number, number] = [15, 60];
export const ZOOM_RANGE: [number, number] = [0.6, 3];

/** Tinggi pandang kamera ortografis (satuan sel) pada zoom 1; disetel agar seluruh kantor 38×25 terlihat sampai layar 4:3. */
export const VIEW_HEIGHT = 38;
/** Lebar pandang minimum pada zoom 1, agar kantor tetap muat di layar yang sempit atau hampir persegi. */
export const VIEW_MIN_WIDTH = 52;

/** Tinggi pandang kamera untuk rasio layar dan zoom tertentu. */
export function viewHeight(aspect: number, zoom: number): number {
  return Math.max(VIEW_HEIGHT, VIEW_MIN_WIDTH / aspect) / zoom;
}

const clamp = (v: number, [lo, hi]: [number, number]) => Math.min(hi, Math.max(lo, v));

export function clampCamera(c: CameraState): CameraState {
  return {
    azimuthDeg: clamp(c.azimuthDeg, AZIMUTH_RANGE),
    elevationDeg: clamp(c.elevationDeg, ELEVATION_RANGE),
    zoom: clamp(c.zoom, ZOOM_RANGE),
  };
}

/** Posisi kamera relatif terhadap titik pandang, sama dengan updateCamera() di prototipe. */
export function cameraOffset(c: CameraState, distance: number): { x: number; y: number; z: number } {
  const az = (c.azimuthDeg * Math.PI) / 180;
  const el = (c.elevationDeg * Math.PI) / 180;
  return {
    x: distance * Math.sin(az) * Math.cos(el),
    y: distance * Math.sin(el),
    z: distance * Math.cos(az) * Math.cos(el),
  };
}
