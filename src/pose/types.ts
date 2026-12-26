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
  | 'model-load-failed'
  | 'unknown';

export interface PoseCameraError {
  code: PoseCameraErrorCode;
  title: string;
  message: string;
}

export interface PoseDetectionSummary {
  isPersonDetected: boolean;
  landmarkCount: number;
}

/**
 * Standardized pose frame payload designed to feed future push-up form
 * analysis and rep-counting modules without coupling them to MediaPipe internals.
 */
export interface PoseFrameResult {
  landmarks: NormalizedLandmark[];
  timestampMs: number;
}

/**
 * Canonical MediaPipe Pose landmark indices for upper-body push-up tracking.
 * Exported here for reuse in future form & rep-counting modules.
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
