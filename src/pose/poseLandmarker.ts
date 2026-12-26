import type { PoseLandmarker } from '@mediapipe/tasks-vision';
import type { PoseFrameResult } from './types';

const POSE_MODEL_ASSET_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

export type PoseRuntimeDelegate = 'GPU' | 'CPU';

export interface PoseLandmarkerHandle {
  landmarker: PoseLandmarker;
  delegate: PoseRuntimeDelegate;
  connections: Array<{ start: number; end: number }>;
  detectFrame: (video: HTMLVideoElement, timestampMs: number) => PoseFrameResult | null;
  dispose: () => void;
}

function formatErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  return String(err);
}

async function createWithDelegate(
  delegate: PoseRuntimeDelegate,
): Promise<PoseLandmarkerHandle> {
  const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');

  // Calling forVisionTasks() without a hardcoded base URL automatically matches
  // the installed @mediapipe/tasks-vision version via MediaPipe's versioned CDN.
  const vision = await FilesetResolver.forVisionTasks();
  const landmarker = await PoseLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: POSE_MODEL_ASSET_URL,
      delegate,
    },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
    outputSegmentationMasks: false,
  });

  const connections = PoseLandmarker.POSE_CONNECTIONS ?? [];

  return {
    landmarker,
    delegate,
    connections,
    detectFrame(video: HTMLVideoElement, timestampMs: number): PoseFrameResult | null {
      const result = landmarker.detectForVideo(video, timestampMs);
      const firstPose = result.landmarks?.[0];
      if (!firstPose || firstPose.length === 0) {
        return null;
      }
      return {
        landmarks: firstPose,
        timestampMs,
      };
    },
    dispose() {
      landmarker.close();
    },
  };
}

/**
 * Loads the MediaPipe Pose Landmarker locally in the browser.
 * Tries GPU acceleration first and falls back to CPU if WebGL/GPU initialization fails,
 * preserving both error reasons if initialization fails completely.
 */
export async function createPoseLandmarkerHandle(): Promise<PoseLandmarkerHandle> {
  try {
    return await createWithDelegate('GPU');
  } catch (gpuError) {
    const gpuMessage = formatErrorMessage(gpuError);
    if (import.meta.env?.DEV) {
      console.warn('[PushBattle AI] GPU PoseLandmarker init failed, retrying on CPU:', gpuMessage);
    }

    try {
      return await createWithDelegate('CPU');
    } catch (cpuError) {
      const cpuMessage = formatErrorMessage(cpuError);
      throw new Error(`GPU init failed (${gpuMessage}); CPU fallback failed (${cpuMessage}).`);
    }
  }
}
