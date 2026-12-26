import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import type { FrameDimensions } from './types';

function hasValidFrameDimensions(frame?: FrameDimensions): frame is FrameDimensions {
  return (
    frame !== undefined &&
    Number.isFinite(frame.width) &&
    Number.isFinite(frame.height) &&
    frame.width > 0 &&
    frame.height > 0
  );
}

/**
 * Calculates the interior angle ABC (in degrees, 0..180) at vertex `b`
 * in video-frame pixel coordinates to eliminate aspect-ratio distortion
 * across 16:9, 4:3, and portrait video streams.
 *
 * Returns null if any landmark is invalid, frame dimensions are invalid,
 * or segments collapse to zero length.
 */
export function calculateAngleDeg(
  a: NormalizedLandmark | undefined,
  b: NormalizedLandmark | undefined,
  c: NormalizedLandmark | undefined,
  frame?: FrameDimensions,
): number | null {
  if (!a || !b || !c) return null;
  if (
    !Number.isFinite(a.x) ||
    !Number.isFinite(a.y) ||
    !Number.isFinite(b.x) ||
    !Number.isFinite(b.y) ||
    !Number.isFinite(c.x) ||
    !Number.isFinite(c.y)
  ) {
    return null;
  }

  const scaleX = hasValidFrameDimensions(frame) ? frame.width : 1;
  const scaleY = hasValidFrameDimensions(frame) ? frame.height : 1;

  const bax = (a.x - b.x) * scaleX;
  const bay = (a.y - b.y) * scaleY;
  const bcx = (c.x - b.x) * scaleX;
  const bcy = (c.y - b.y) * scaleY;

  const magBA = Math.hypot(bax, bay);
  const magBC = Math.hypot(bcx, bcy);
  if (magBA < 1e-4 || magBC < 1e-4) {
    return null;
  }

  const cosine = Math.max(-1, Math.min(1, (bax * bcx + bay * bcy) / (magBA * magBC)));
  return (Math.acos(cosine) * 180) / Math.PI;
}

/**
 * Returns whether a landmark meets the configured visibility/presence threshold.
 */
export function isLandmarkReliable(
  landmark: NormalizedLandmark | undefined,
  minVisibility: number,
): landmark is NormalizedLandmark {
  if (!landmark) return false;
  if (!Number.isFinite(landmark.x) || !Number.isFinite(landmark.y)) return false;
  if (typeof landmark.visibility === 'number' && landmark.visibility < minVisibility) {
    return false;
  }
  if (typeof landmark.presence === 'number' && landmark.presence < minVisibility) {
    return false;
  }
  return true;
}

/**
 * Computes the average visibility score across a set of landmarks.
 * Missing visibility values default to 1 (common on synthetic test frames).
 */
export function averageLandmarkVisibility(landmarks: Array<NormalizedLandmark | undefined>): number {
  if (landmarks.length === 0) return 0;
  let total = 0;
  for (const lm of landmarks) {
    if (!lm) return 0;
    total += typeof lm.visibility === 'number' ? lm.visibility : 1;
  }
  return total / landmarks.length;
}
