import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { POSE_LANDMARK_INDEX } from './types';

const DEFAULT_MIN_VISIBILITY = 0.45;

const PRIMARY_JOINT_INDICES = new Set<number>([
  POSE_LANDMARK_INDEX.LEFT_SHOULDER,
  POSE_LANDMARK_INDEX.RIGHT_SHOULDER,
  POSE_LANDMARK_INDEX.LEFT_ELBOW,
  POSE_LANDMARK_INDEX.RIGHT_ELBOW,
  POSE_LANDMARK_INDEX.LEFT_WRIST,
  POSE_LANDMARK_INDEX.RIGHT_WRIST,
  POSE_LANDMARK_INDEX.LEFT_HIP,
  POSE_LANDMARK_INDEX.RIGHT_HIP,
]);

function isVisible(
  landmark: NormalizedLandmark | undefined,
  minVisibility: number,
): landmark is NormalizedLandmark {
  if (!landmark) return false;
  if (typeof landmark.visibility === 'number' && landmark.visibility < minVisibility) {
    return false;
  }
  if (typeof landmark.presence === 'number' && landmark.presence < minVisibility) {
    return false;
  }
  return (
    Number.isFinite(landmark.x) &&
    Number.isFinite(landmark.y) &&
    landmark.x >= -0.05 &&
    landmark.x <= 1.05 &&
    landmark.y >= -0.05 &&
    landmark.y <= 1.05
  );
}

/**
 * Clears the overlay canvas without disturbing its backing pixel dimensions.
 */
export function clearPoseOverlay(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.clearRect(0, 0, width, height);
}

const BODY_ALIGNMENT_EDGES = new Set<string>([
  `${POSE_LANDMARK_INDEX.LEFT_SHOULDER}-${POSE_LANDMARK_INDEX.LEFT_HIP}`,
  `${POSE_LANDMARK_INDEX.RIGHT_SHOULDER}-${POSE_LANDMARK_INDEX.RIGHT_HIP}`,
  `${POSE_LANDMARK_INDEX.LEFT_HIP}-${POSE_LANDMARK_INDEX.LEFT_ANKLE}`,
  `${POSE_LANDMARK_INDEX.RIGHT_HIP}-${POSE_LANDMARK_INDEX.RIGHT_ANKLE}`,
  `${POSE_LANDMARK_INDEX.LEFT_HIP}-${POSE_LANDMARK_INDEX.LEFT_KNEE}`,
  `${POSE_LANDMARK_INDEX.RIGHT_HIP}-${POSE_LANDMARK_INDEX.RIGHT_KNEE}`,
  `${POSE_LANDMARK_INDEX.LEFT_KNEE}-${POSE_LANDMARK_INDEX.LEFT_ANKLE}`,
  `${POSE_LANDMARK_INDEX.RIGHT_KNEE}-${POSE_LANDMARK_INDEX.RIGHT_ANKLE}`,
]);

function isAlignmentEdge(start: number, end: number): boolean {
  return BODY_ALIGNMENT_EDGES.has(`${start}-${end}`) || BODY_ALIGNMENT_EDGES.has(`${end}-${start}`);
}

/**
 * Renders the detected skeleton overlay directly in video-frame pixel space.
 * Syncs landmark visibility with the configured threshold and highlights
 * torso/leg alignment edges in crimson when misalignment is confirmed.
 */
export function drawPoseOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  landmarks: NormalizedLandmark[],
  connections: Array<{ start: number; end: number }>,
  isAligned: boolean | null = null,
  minVisibility: number = DEFAULT_MIN_VISIBILITY,
): void {
  ctx.clearRect(0, 0, width, height);
  if (landmarks.length === 0 || width === 0 || height === 0) return;

  const scale = Math.max(0.85, Math.min(2, Math.min(width, height) / 640));

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Dark subtle under-stroke for high contrast against bright walls or clothing
  ctx.strokeStyle = 'rgba(7, 13, 26, 0.72)';
  ctx.lineWidth = 5 * scale;
  ctx.beginPath();
  for (const conn of connections) {
    const start = landmarks[conn.start];
    const end = landmarks[conn.end];
    if (!isVisible(start, minVisibility) || !isVisible(end, minVisibility)) continue;
    ctx.moveTo(start.x * width, start.y * height);
    ctx.lineTo(end.x * width, end.y * height);
  }
  ctx.stroke();

  // Primary athletic blue skeleton bones
  ctx.strokeStyle = '#3B82F6';
  ctx.lineWidth = 2.6 * scale;
  ctx.beginPath();
  for (const conn of connections) {
    if (isAligned === false && isAlignmentEdge(conn.start, conn.end)) continue;
    const start = landmarks[conn.start];
    const end = landmarks[conn.end];
    if (!isVisible(start, minVisibility) || !isVisible(end, minVisibility)) continue;
    ctx.moveTo(start.x * width, start.y * height);
    ctx.lineTo(end.x * width, end.y * height);
  }
  ctx.stroke();

  // Highlight misaligned torso/leg segments in muted crimson for quick visual debugging
  if (isAligned === false) {
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 3 * scale;
    ctx.beginPath();
    for (const conn of connections) {
      if (!isAlignmentEdge(conn.start, conn.end)) continue;
      const start = landmarks[conn.start];
      const end = landmarks[conn.end];
      if (!isVisible(start, minVisibility) || !isVisible(end, minVisibility)) continue;
      ctx.moveTo(start.x * width, start.y * height);
      ctx.lineTo(end.x * width, end.y * height);
    }
    ctx.stroke();
  }

  // Joint landmark nodes (skip face landmarks 0..10 to keep overlay focused on body pose)
  for (let i = POSE_LANDMARK_INDEX.LEFT_SHOULDER; i < landmarks.length; i += 1) {
    const point = landmarks[i];
    if (!isVisible(point, minVisibility)) continue;

    const x = point.x * width;
    const y = point.y * height;
    const isPrimary = PRIMARY_JOINT_INDICES.has(i);
    const radius = (isPrimary ? 5.2 : 3.1) * scale;

    ctx.beginPath();
    ctx.arc(x, y, radius + 1.4 * scale, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(7, 13, 26, 0.85)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = isPrimary ? '#F8FAFC' : '#93C5FD';
    ctx.fill();

    if (isPrimary) {
      ctx.beginPath();
      ctx.arc(x, y, 2.2 * scale, 0, Math.PI * 2);
      ctx.fillStyle = '#DC2626';
      ctx.fill();
    }
  }

  ctx.restore();
}
