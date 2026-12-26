import { useCallback, useEffect, useRef, useState } from 'react';
import { clearPoseOverlay, drawPoseOverlay } from '../pose/drawPoseOverlay';
import {
  createPoseLandmarkerHandle,
  type PoseLandmarkerHandle,
  type PoseRuntimeDelegate,
} from '../pose/poseLandmarker';
import { DEFAULT_PUSH_UP_THRESHOLDS } from '../pose/pushUpConfig';
import { PushUpCounter } from '../pose/pushUpCounter';
import type {
  PoseCameraError,
  PoseCameraStatus,
  PoseDetectionSummary,
  PushUpMetrics,
  PushUpThresholds,
} from '../pose/types';

function formatUnknownError(error: unknown): string | undefined {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return undefined;
}

function mapCameraError(error: unknown): PoseCameraError {
  const detail = formatUnknownError(error);

  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
      return {
        code: 'permission-denied',
        title: 'Camera permission denied',
        message:
          'Allow camera access in your browser site settings, then click Retry to start pose detection.',
        detail,
      };
    }
    if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
      return {
        code: 'device-not-found',
        title: 'No camera detected',
        message: 'Connect a webcam or switch to a device with a working camera and try again.',
        detail,
      };
    }
    if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
      return {
        code: 'device-in-use',
        title: 'Camera is currently unavailable',
        message: 'Close any other app or browser tab using your camera, then try again.',
        detail,
      };
    }
  }

  return {
    code: 'unknown',
    title: 'Unable to start camera',
    message: 'Check your browser camera permissions and try again.',
    detail,
  };
}

export interface UsePoseCameraResult {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  status: PoseCameraStatus;
  error: PoseCameraError | null;
  detection: PoseDetectionSummary;
  metrics: PushUpMetrics;
  thresholds: PushUpThresholds;
  delegate: PoseRuntimeDelegate | null;
  startCamera: () => Promise<void>;
  stopCamera: () => void;
  resetCounter: () => void;
  updateThresholds: (overrides: Partial<PushUpThresholds>) => void;
  resetThresholds: () => void;
}

const EMPTY_DETECTION: PoseDetectionSummary = {
  isPersonDetected: false,
  landmarkCount: 0,
};

const INITIAL_METRICS: PushUpMetrics = {
  count: 0,
  phase: 'idle',
  feedback: null,
  elbowAngleDeg: null,
  bodyLineAngleDeg: null,
  lowestElbowAngleDeg: null,
  isAligned: null,
  trackedSide: 'none',
  hasValidPose: false,
};

function metricsDiffer(prev: PushUpMetrics, next: PushUpMetrics): boolean {
  const prevElbow = prev.elbowAngleDeg === null ? null : Math.round(prev.elbowAngleDeg);
  const nextElbow = next.elbowAngleDeg === null ? null : Math.round(next.elbowAngleDeg);
  const prevBody = prev.bodyLineAngleDeg === null ? null : Math.round(prev.bodyLineAngleDeg);
  const nextBody = next.bodyLineAngleDeg === null ? null : Math.round(next.bodyLineAngleDeg);
  const prevLow = prev.lowestElbowAngleDeg === null ? null : Math.round(prev.lowestElbowAngleDeg);
  const nextLow = next.lowestElbowAngleDeg === null ? null : Math.round(next.lowestElbowAngleDeg);

  return (
    prev.count !== next.count ||
    prev.phase !== next.phase ||
    prev.feedback !== next.feedback ||
    prev.isAligned !== next.isAligned ||
    prev.trackedSide !== next.trackedSide ||
    prev.hasValidPose !== next.hasValidPose ||
    prevElbow !== nextElbow ||
    prevBody !== nextBody ||
    prevLow !== nextLow
  );
}

export function usePoseCamera(): UsePoseCameraResult {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const handleRef = useRef<PoseLandmarkerHandle | null>(null);
  const counterRef = useRef<PushUpCounter | null>(null);
  if (!counterRef.current) {
    counterRef.current = new PushUpCounter(DEFAULT_PUSH_UP_THRESHOLDS);
  }
  const minVisibilityRef = useRef<number>(DEFAULT_PUSH_UP_THRESHOLDS.minLandmarkVisibility);

  const rafIdRef = useRef<number | null>(null);
  const isRunningRef = useRef(false);
  const sessionIdRef = useRef(0);
  const lastVideoTimeRef = useRef(-1);
  const lastTimestampMsRef = useRef(0);
  const lastDetectedRef = useRef<PoseDetectionSummary>(EMPTY_DETECTION);
  const lastMetricsRef = useRef<PushUpMetrics>(INITIAL_METRICS);
  const lastMetricsPushMsRef = useRef(0);

  const [status, setStatus] = useState<PoseCameraStatus>('idle');
  const [error, setError] = useState<PoseCameraError | null>(null);
  const [detection, setDetection] = useState<PoseDetectionSummary>(EMPTY_DETECTION);
  const [metrics, setMetrics] = useState<PushUpMetrics>(INITIAL_METRICS);
  const [thresholds, setThresholds] = useState<PushUpThresholds>(DEFAULT_PUSH_UP_THRESHOLDS);
  const [delegate, setDelegate] = useState<PoseRuntimeDelegate | null>(null);

  const pushMetricsIfChanged = useCallback((next: PushUpMetrics, nowMs: number, force = false) => {
    const prev = lastMetricsRef.current;
    const criticalChange =
      prev.count !== next.count ||
      prev.phase !== next.phase ||
      prev.feedback !== next.feedback ||
      prev.isAligned !== next.isAligned ||
      prev.trackedSide !== next.trackedSide ||
      prev.hasValidPose !== next.hasValidPose;

    if (
      force ||
      criticalChange ||
      (metricsDiffer(prev, next) && nowMs - lastMetricsPushMsRef.current >= 75)
    ) {
      lastMetricsRef.current = next;
      lastMetricsPushMsRef.current = nowMs;
      setMetrics(next);
    }
  }, []);

  const stopTracksAndLoop = useCallback(() => {
    isRunningRef.current = false;

    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }

    const video = videoRef.current;
    if (video) {
      video.pause();
      video.srcObject = null;
    }

    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        clearPoseOverlay(ctx, canvas.width, canvas.height);
      }
    }

    lastVideoTimeRef.current = -1;
    lastDetectedRef.current = EMPTY_DETECTION;
    setDetection(EMPTY_DETECTION);

    // Clear in-progress rep state cleanly while keeping completed count until explicit reset
    const pausedSnapshot = counterRef.current!.resetMotionState();
    lastMetricsRef.current = pausedSnapshot;
    setMetrics(pausedSnapshot);
  }, []);

  const stopCamera = useCallback(() => {
    sessionIdRef.current += 1;
    stopTracksAndLoop();
    setError(null);
    setStatus('idle');
  }, [stopTracksAndLoop]);

  const resetCounter = useCallback(() => {
    const next = counterRef.current!.reset();
    lastMetricsRef.current = next;
    lastMetricsPushMsRef.current = performance.now();
    setMetrics(next);
  }, []);

  const updateThresholds = useCallback((overrides: Partial<PushUpThresholds>) => {
    const next = counterRef.current!.updateThresholds(overrides);
    minVisibilityRef.current = next.minLandmarkVisibility;
    setThresholds(next);
  }, []);

  const resetThresholds = useCallback(() => {
    const next = counterRef.current!.updateThresholds(DEFAULT_PUSH_UP_THRESHOLDS);
    minVisibilityRef.current = next.minLandmarkVisibility;
    setThresholds(next);
  }, []);

  const runDetectionLoop = useCallback(
    (activeSessionId: number) => {
      const tick = () => {
        if (!isRunningRef.current || sessionIdRef.current !== activeSessionId) {
          return;
        }

        const video = videoRef.current;
        const canvas = canvasRef.current;
        const handle = handleRef.current;
        const counter = counterRef.current;

        if (
          video &&
          canvas &&
          handle &&
          counter &&
          video.readyState >= 2 &&
          video.videoWidth > 0 &&
          video.videoHeight > 0
        ) {
          if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
          }

          if (video.currentTime !== lastVideoTimeRef.current) {
            lastVideoTimeRef.current = video.currentTime;

            const now = performance.now();
            const timestampMs =
              now > lastTimestampMsRef.current ? now : lastTimestampMsRef.current + 1;
            lastTimestampMsRef.current = timestampMs;

            const ctx = canvas.getContext('2d');
            if (ctx) {
              try {
                const frame = handle.detectFrame(video, timestampMs);
                if (frame) {
                  const nextMetrics = counter.processFrame(frame.landmarks, timestampMs, {
                    width: video.videoWidth,
                    height: video.videoHeight,
                  });
                  drawPoseOverlay(
                    ctx,
                    canvas.width,
                    canvas.height,
                    frame.landmarks,
                    handle.connections,
                    nextMetrics.isAligned,
                    minVisibilityRef.current,
                  );

                  const nextSummary: PoseDetectionSummary = {
                    isPersonDetected: true,
                    landmarkCount: frame.landmarks.length,
                  };
                  if (
                    lastDetectedRef.current.isPersonDetected !== nextSummary.isPersonDetected ||
                    lastDetectedRef.current.landmarkCount !== nextSummary.landmarkCount
                  ) {
                    lastDetectedRef.current = nextSummary;
                    setDetection(nextSummary);
                  }

                  pushMetricsIfChanged(nextMetrics, timestampMs);
                } else {
                  clearPoseOverlay(ctx, canvas.width, canvas.height);
                  const nextMetrics = counter.processMissingFrame(timestampMs);
                  if (
                    lastDetectedRef.current.isPersonDetected ||
                    lastDetectedRef.current.landmarkCount !== 0
                  ) {
                    lastDetectedRef.current = EMPTY_DETECTION;
                    setDetection(EMPTY_DETECTION);
                  }
                  pushMetricsIfChanged(nextMetrics, timestampMs);
                }
              } catch (frameError) {
                if (import.meta.env?.DEV) {
                  console.warn('[PushBattle AI] Pose frame processing error:', frameError);
                }
                clearPoseOverlay(ctx, canvas.width, canvas.height);
                const nextMetrics = counter.processMissingFrame(timestampMs);
                pushMetricsIfChanged(nextMetrics, timestampMs);
              }
            }
          }
        }

        rafIdRef.current = window.requestAnimationFrame(tick);
      };

      rafIdRef.current = window.requestAnimationFrame(tick);
    },
    [pushMetricsIfChanged],
  );

  const startCamera = useCallback(async () => {
    const activeSessionId = sessionIdRef.current + 1;
    sessionIdRef.current = activeSessionId;

    stopTracksAndLoop();
    setError(null);

    if (!window.isSecureContext) {
      setError({
        code: 'insecure-context',
        title: 'Secure connection required',
        message: 'Camera access requires HTTPS (or localhost). Open this page over HTTPS and try again.',
      });
      setStatus('error');
      return;
    }

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      setError({
        code: 'unsupported',
        title: 'Camera not supported',
        message: 'Your current browser does not support live camera access. Try Chrome, Edge, or Safari.',
      });
      setStatus('error');
      return;
    }

    setStatus('requesting-camera');

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
    } catch (cameraErr) {
      if (sessionIdRef.current !== activeSessionId) return;
      setError(mapCameraError(cameraErr));
      setStatus('error');
      return;
    }

    if (sessionIdRef.current !== activeSessionId) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }

    streamRef.current = stream;

    const video = videoRef.current;
    if (video) {
      video.srcObject = stream;
      try {
        await video.play();
      } catch (playErr) {
        if (sessionIdRef.current !== activeSessionId) return;
        const playDetail = formatUnknownError(playErr);
        if (import.meta.env?.DEV) {
          console.warn('[PushBattle AI] video.play() failed:', playDetail ?? playErr);
        }
        // Only treat hard playback failures as fatal (AbortError occurs naturally on rapid stop/switch)
        if (!(playErr instanceof DOMException && playErr.name === 'AbortError')) {
          stopTracksAndLoop();
          setError({
            code: 'video-play-failed',
            title: 'Camera preview could not play',
            message:
              'Your browser blocked live video playback. Tap Retry or interact with the page and try again.',
            detail: playDetail,
          });
          setStatus('error');
          return;
        }
      }
    }

    if (sessionIdRef.current !== activeSessionId) {
      stopTracksAndLoop();
      return;
    }

    // Load MediaPipe Pose Landmarker locally once per mount
    if (!handleRef.current) {
      setStatus('loading-model');
      try {
        const handle = await createPoseLandmarkerHandle();
        if (sessionIdRef.current !== activeSessionId) {
          handle.dispose();
          return;
        }
        handleRef.current = handle;
        setDelegate(handle.delegate);
      } catch (modelErr) {
        if (sessionIdRef.current !== activeSessionId) return;
        const detail = formatUnknownError(modelErr);
        stopTracksAndLoop();
        setError({
          code: 'model-load-failed',
          title: 'Could not load pose model',
          message:
            'MediaPipe Pose Landmarker failed to initialize. Check your internet connection or browser WebGL support, then click Retry.',
          detail,
        });
        setStatus('error');
        return;
      }
    }

    isRunningRef.current = true;
    setStatus('active');
    runDetectionLoop(activeSessionId);
  }, [runDetectionLoop, stopTracksAndLoop]);

  useEffect(() => {
    return () => {
      sessionIdRef.current += 1;
      stopTracksAndLoop();
      if (handleRef.current) {
        handleRef.current.dispose();
        handleRef.current = null;
      }
    };
  }, [stopTracksAndLoop]);

  return {
    videoRef,
    canvasRef,
    status,
    error,
    detection,
    metrics,
    thresholds,
    delegate,
    startCamera,
    stopCamera,
    resetCounter,
    updateThresholds,
    resetThresholds,
  };
}
