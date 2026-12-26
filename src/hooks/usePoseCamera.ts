import { useCallback, useEffect, useRef, useState } from 'react';
import { clearPoseOverlay, drawPoseOverlay } from '../pose/drawPoseOverlay';
import {
  createPoseLandmarkerHandle,
  type PoseLandmarkerHandle,
  type PoseRuntimeDelegate,
} from '../pose/poseLandmarker';
import type {
  PoseCameraError,
  PoseCameraStatus,
  PoseDetectionSummary,
} from '../pose/types';

function mapCameraError(error: unknown): PoseCameraError {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
      return {
        code: 'permission-denied',
        title: 'Camera permission denied',
        message:
          'Allow camera access in your browser site settings, then click Retry to start pose detection.',
      };
    }
    if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
      return {
        code: 'device-not-found',
        title: 'No camera detected',
        message: 'Connect a webcam or switch to a device with a working camera and try again.',
      };
    }
    if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
      return {
        code: 'device-in-use',
        title: 'Camera is currently unavailable',
        message: 'Close any other app or browser tab using your camera, then try again.',
      };
    }
  }

  return {
    code: 'unknown',
    title: 'Unable to start camera',
    message: 'Check your browser camera permissions and try again.',
  };
}

export interface UsePoseCameraResult {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  status: PoseCameraStatus;
  error: PoseCameraError | null;
  detection: PoseDetectionSummary;
  delegate: PoseRuntimeDelegate | null;
  startCamera: () => Promise<void>;
  stopCamera: () => void;
}

const EMPTY_DETECTION: PoseDetectionSummary = {
  isPersonDetected: false,
  landmarkCount: 0,
};

export function usePoseCamera(): UsePoseCameraResult {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const handleRef = useRef<PoseLandmarkerHandle | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const isRunningRef = useRef(false);
  const sessionIdRef = useRef(0);
  const lastVideoTimeRef = useRef(-1);
  const lastTimestampMsRef = useRef(0);
  const lastDetectedRef = useRef<PoseDetectionSummary>(EMPTY_DETECTION);

  const [status, setStatus] = useState<PoseCameraStatus>('idle');
  const [error, setError] = useState<PoseCameraError | null>(null);
  const [detection, setDetection] = useState<PoseDetectionSummary>(EMPTY_DETECTION);
  const [delegate, setDelegate] = useState<PoseRuntimeDelegate | null>(null);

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
  }, []);

  const stopCamera = useCallback(() => {
    sessionIdRef.current += 1;
    stopTracksAndLoop();
    setError(null);
    setStatus('idle');
  }, [stopTracksAndLoop]);

  const runDetectionLoop = useCallback((activeSessionId: number) => {
    const tick = () => {
      if (!isRunningRef.current || sessionIdRef.current !== activeSessionId) {
        return;
      }

      const video = videoRef.current;
      const canvas = canvasRef.current;
      const handle = handleRef.current;

      if (video && canvas && handle && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }

        if (video.currentTime !== lastVideoTimeRef.current) {
          lastVideoTimeRef.current = video.currentTime;

          const now = performance.now();
          const timestampMs = now > lastTimestampMsRef.current ? now : lastTimestampMsRef.current + 1;
          lastTimestampMsRef.current = timestampMs;

          const ctx = canvas.getContext('2d');
          if (ctx) {
            try {
              const frame = handle.detectFrame(video, timestampMs);
              if (frame) {
                drawPoseOverlay(ctx, canvas.width, canvas.height, frame.landmarks, handle.connections);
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
              } else {
                clearPoseOverlay(ctx, canvas.width, canvas.height);
                if (lastDetectedRef.current.isPersonDetected || lastDetectedRef.current.landmarkCount !== 0) {
                  lastDetectedRef.current = EMPTY_DETECTION;
                  setDetection(EMPTY_DETECTION);
                }
              }
            } catch {
              // Skip a transient frame error without crashing the camera preview
              clearPoseOverlay(ctx, canvas.width, canvas.height);
            }
          }
        }
      }

      rafIdRef.current = window.requestAnimationFrame(tick);
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  }, []);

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
      } catch {
        // Autoplay may resolve once metadata finishes loading on some mobile browsers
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
      } catch {
        if (sessionIdRef.current !== activeSessionId) return;
        stopTracksAndLoop();
        setError({
          code: 'model-load-failed',
          title: 'Could not load pose model',
          message:
            'MediaPipe Pose Landmarker failed to initialize. Check your internet connection and click Retry.',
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
    delegate,
    startCamera,
    stopCamera,
  };
}
