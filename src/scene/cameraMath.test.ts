import { describe, expect, it } from 'vitest';
import { AZIMUTH_RANGE, CAMERA_DEFAULT, clampCamera, ELEVATION_RANGE, ZOOM_RANGE } from './cameraMath';

describe('clampCamera', () => {
  const c = (azimuthDeg: number, elevationDeg = 34, zoom = 1.2) => clampCamera({ azimuthDeg, elevationDeg, zoom });

  it('membatasi azimut agar sisi terbuka tetap menghadap kamera', () => {
    expect(c(300).azimuthDeg).toBe(AZIMUTH_RANGE[1]);
    expect(c(-50).azimuthDeg).toBe(AZIMUTH_RANGE[0]);
    expect(AZIMUTH_RANGE[0]).toBeGreaterThanOrEqual(0);
    expect(AZIMUTH_RANGE[1]).toBeLessThanOrEqual(90);
  });

  it('membatasi zoom dan elevasi', () => {
    expect(c(56, 34, 99).zoom).toBe(3);
    expect(c(56, 34, 0.01).zoom).toBe(0.6);
    expect(c(56, 5).elevationDeg).toBe(15);
    expect(c(56, 89).elevationDeg).toBe(60);
    expect(ZOOM_RANGE).toEqual([0.6, 3]);
    expect(ELEVATION_RANGE).toEqual([15, 60]);
  });

  it('nilai awal mengikuti prototipe dan tidak diubah oleh clamp', () => {
    expect(CAMERA_DEFAULT).toEqual({ azimuthDeg: 56, elevationDeg: 34, zoom: 1.2 });
    expect(clampCamera(CAMERA_DEFAULT)).toEqual(CAMERA_DEFAULT);
  });
});

describe('viewHeight', () => {
  it('memakai VIEW_HEIGHT di layar lebar dan melebar di layar sempit', async () => {
    const { viewHeight, VIEW_HEIGHT, VIEW_MIN_WIDTH } = await import('./cameraMath');
    expect(viewHeight(16 / 9, 1)).toBe(VIEW_HEIGHT);
    expect(viewHeight(1, 1) * 1).toBe(VIEW_MIN_WIDTH);
    expect(viewHeight(1, 2)).toBe(VIEW_MIN_WIDTH / 2);
  });
});
