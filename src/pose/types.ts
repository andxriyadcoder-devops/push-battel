import type { NormalizedLandmark } from '@mediapipe/tasks-vision';

export type PoseCameraStatus =
  | 'idle'
  | 'requesting-camera'
  | 'loading-model'
  | 'active'
  | 'error';

export type PoseCameraErrorCode =
  | 'unsupported'
  | 'insecure-context'
  | 'permission-denied'
  | 'device-not-found'
  | 'device-in-use'
  | 'video-play-failed'
  | 'model-load-failed'
  | 'unknown';

export interface PoseCameraError {
  code: PoseCameraErrorCode;
  title: string;
  message: string;
  detail?: string;
}

export interface PoseDetectionSummary {
  isPersonDetected: boolean;
  landmarkCount: number;
}

/**
 * Video frame dimensions in pixels, used to convert normalized [0..1] landmarks
 * into pixel space so 2D joint angles are free from aspect-ratio distortion.
 */
export interface FrameDimensions {
  width: number;
  height: number;
}

/**
 * Standardized pose frame payload designed to feed push-up form
 * analysis and rep-counting modules without coupling them to MediaPipe internals.
 */
export interface PoseFrameResult {
  landmarks: NormalizedLandmark[];
  timestampMs: number;
}

/**
 * Push-up repetition movement state machine phases.
 */
export type PushUpPhase = 'idle' | 'top' | 'descending' | 'bottom' | 'ascending';

/**
 * Actionable form feedback messages shown during push-up detection.
 */
export type PushUpFeedback =
  | 'Good Form'
  | 'Go Lower'
  | 'Extend Your Arms'
  | 'Body Alignment Incorrect'
  | 'Alignment Unverified';

export type TrackedBodySide = 'left' | 'right' | 'none';

/**
 * Configurable detection thresholds so sensitivity can be tuned during testing.
 */
export interface PushUpThresholds {
  /** Minimum MediaPipe visibility (and presence, if present) score required to trust a joint landmark. */
  minLandmarkVisibility: number;
  /** Elbow angle (degrees) considered fully extended at the top position. */
  topElbowAngleDeg: number;
  /** Elbow angle (degrees) considered low enough for a valid bottom position. */
  bottomElbowAngleDeg: number;
  /** Elbow angle (degrees) below which downward movement begins from the top. */
  descentTriggerAngleDeg: number;
  /** Elbow angle (degrees) above which upward movement begins from the bottom. */
  ascentTriggerAngleDeg: number;
  /** Margin below topElbowAngleDeg where returning from descending triggers "Go Lower". */
  partialLowReturnMarginDeg: number;
  /** Minimum rise above ascentTriggerAngleDeg before dropping back flags "Extend Your Arms". */
  incompleteExtensionMinRiseDeg: number;
  /** Minimum shoulder-hip-ankle angle (degrees) considered a straight plank line. */
  bodyAlignmentMinDeg: number;
  /** Exponential moving average factor (0..1] for smoothing angle jitter. */
  angleSmoothingAlpha: number;
  /** Minimum consecutive valid frames required to confirm top or bottom positions. */
  stateHoldFrames: number;
  /** Minimum elapsed duration (ms) required to confirm top or bottom positions (FPS-independent). */
  stateConfirmMs: number;
  /** Continuous duration (ms) misalignment must persist before rejecting a repetition. */
  misalignmentConfirmMs: number;
  /** Elapsed time (ms) without a valid pose before pausing active motion state safely. */
  dropoutTimeoutMs: number;
  /** Minimum duration (ms) for a valid complete push-up repetition. */
  minRepDurationMs: number;
  /** Maximum duration (ms) before an unfinished repetition resets safely. */
  maxRepDurationMs: number;
}

/**
 * Snapshot emitted by the push-up counter for UI rendering and debugging.
 */
export interface PushUpMetrics {
  count: number;
  phase: PushUpPhase;
  feedback: PushUpFeedback | null;
  elbowAngleDeg: number | null;
  bodyLineAngleDeg: number | null;
  lowestElbowAngleDeg: number | null;
  isAligned: boolean | null;
  trackedSide: TrackedBodySide;
  hasValidPose: boolean;
}

/**
 * Canonical MediaPipe Pose landmark indices for upper-body push-up tracking.
 */
export const POSE_LANDMARK_INDEX = {
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
} as const;
