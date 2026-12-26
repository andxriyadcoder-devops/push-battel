import { describe, expect, it } from 'vitest';
import { calculateAngleDeg, isLandmarkReliable } from '../geometry';
import type { FrameDimensions } from '../types';

function toNormalized(px: number, py: number, frame: FrameDimensions) {
  return {
    x: px / frame.width,
    y: py / frame.height,
    z: 0,
    visibility: 0.99,
  };
}

describe('calculateAngleDeg aspect-ratio accuracy', () => {
  const frames: Array<{ name: string; dims: FrameDimensions }> = [
    { name: '16:9 landscape (1280x720)', dims: { width: 1280, height: 720 } },
    { name: '4:3 landscape (640x480)', dims: { width: 640, height: 480 } },
    { name: '9:16 portrait (720x1280)', dims: { width: 720, height: 1280 } },
  ];

  for (const { name, dims } of frames) {
    it(`computes true 90° diagonal right angle on ${name}`, () => {
      // Build a rotated 90° angle at center using pixel offsets (35° rotated basis)
      const cx = dims.width / 2;
      const cy = dims.height / 2;
      const len = Math.min(dims.width, dims.height) * 0.25;
      const rad = (35 * Math.PI) / 180;

      const a = toNormalized(cx + Math.cos(rad) * len, cy + Math.sin(rad) * len, dims);
      const b = toNormalized(cx, cy, dims);
      const c = toNormalized(
        cx + Math.cos(rad + Math.PI / 2) * len,
        cy + Math.sin(rad + Math.PI / 2) * len,
        dims,
      );

      const angle = calculateAngleDeg(a, b, c, dims);
      expect(angle).not.toBeNull();
      expect(angle!).toBeCloseTo(90, 4);
    });

    it(`computes true 180° straight line on ${name}`, () => {
      const cx = dims.width / 2;
      const cy = dims.height / 2;
      const len = Math.min(dims.width, dims.height) * 0.25;

      const a = toNormalized(cx - len, cy - len * 0.4, dims);
      const b = toNormalized(cx, cy, dims);
      const c = toNormalized(cx + len, cy + len * 0.4, dims);

      const angle = calculateAngleDeg(a, b, c, dims);
      expect(angle).not.toBeNull();
      expect(angle!).toBeCloseTo(180, 4);
    });
  }

  it('demonstrates correction versus uncorrected normalized 16:9 math', () => {
    const dims: FrameDimensions = { width: 1280, height: 720 };
    const cx = 640;
    const cy = 360;
    const rad = (45 * Math.PI) / 180;
    const len = 180;

    const a = toNormalized(cx + Math.cos(rad) * len, cy + Math.sin(rad) * len, dims);
    const b = toNormalized(cx, cy, dims);
    const c = toNormalized(
      cx + Math.cos(rad + Math.PI / 2) * len,
      cy + Math.sin(rad + Math.PI / 2) * len,
      dims,
    );

    const corrected = calculateAngleDeg(a, b, c, dims)!;
    const uncorrected = calculateAngleDeg(a, b, c)!;

    expect(corrected).toBeCloseTo(90, 4);
    expect(Math.abs(uncorrected - 90)).toBeGreaterThan(20);
  });

  it('rejects degenerate zero-length vectors and non-finite coordinates', () => {
    const dims = { width: 1280, height: 720 };
    expect(
      calculateAngleDeg(
        { x: 0.5, y: 0.5, z: 0, visibility: 0.99 },
        { x: 0.5, y: 0.5, z: 0, visibility: 0.99 },
        { x: 0.6, y: 0.5, z: 0, visibility: 0.99 },
        dims,
      ),
    ).toBeNull();
    expect(
      calculateAngleDeg(
        { x: Number.NaN, y: 0.5, z: 0, visibility: 0.99 },
        { x: 0.5, y: 0.5, z: 0, visibility: 0.99 },
        { x: 0.6, y: 0.5, z: 0, visibility: 0.99 },
        dims,
      ),
    ).toBeNull();
  });
});

describe('isLandmarkReliable', () => {
  it('enforces both visibility and presence thresholds when provided', () => {
    expect(isLandmarkReliable({ x: 0.5, y: 0.5, z: 0, visibility: 0.8, presence: 0.9 }, 0.5)).toBe(
      true,
    );
    expect(isLandmarkReliable({ x: 0.5, y: 0.5, z: 0, visibility: 0.3, presence: 0.9 }, 0.5)).toBe(
      false,
    );
    expect(isLandmarkReliable({ x: 0.5, y: 0.5, z: 0, visibility: 0.9, presence: 0.2 }, 0.5)).toBe(
      false,
    );
    expect(
      isLandmarkReliable(
        { x: 0.5, y: 0.5, z: 0 } as unknown as Parameters<typeof isLandmarkReliable>[0],
        0.5,
      ),
    ).toBe(true);
  });
});
