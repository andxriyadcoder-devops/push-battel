import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  RotateCcw,
  SlidersHorizontal,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useState } from 'react';
import { usePoseCamera } from '../hooks/usePoseCamera';
import type { PushUpFeedback, PushUpPhase } from '../pose/types';
import { BrandMark } from './BrandMark';

interface PoseCameraScreenProps {
  onBack: () => void;
}

const PHASE_LABELS: Record<PushUpPhase, string> = {
  idle: 'Ready',
  top: 'Top Position',
  descending: 'Going Down',
  bottom: 'Lowest Point',
  ascending: 'Going Up',
};

function getFeedbackAppearance(feedback: PushUpFeedback | null): {
  textClass: string;
  isPositive: boolean;
} {
  if (feedback === 'Good Form') {
    return { textClass: 'text-blue-300', isPositive: true };
  }
  if (feedback === 'Body Alignment Incorrect') {
    return { textClass: 'text-red-300', isPositive: false };
  }
  if (feedback === 'Go Lower' || feedback === 'Extend Your Arms') {
    return { textClass: 'text-amber-300', isPositive: false };
  }
  if (feedback === 'Alignment Unverified') {
    return { textClass: 'text-slate-300', isPositive: false };
  }
  return { textClass: 'text-slate-400', isPositive: false };
}

function formatAngle(value: number | null): string {
  return value === null ? '—' : `${Math.round(value)}°`;
}

export function PoseCameraScreen({ onBack }: PoseCameraScreenProps) {
  const {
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
  } = usePoseCamera();

  const [showThresholds, setShowThresholds] = useState(false);

  const isLoading = status === 'requesting-camera' || status === 'loading-model';
  const isActive = status === 'active';
  const showLiveMedia = status === 'loading-model' || status === 'active';
  const feedbackStyle = getFeedbackAppearance(metrics.feedback);

  const handleBack = () => {
    stopCamera();
    onBack();
  };

  return (
    <div className="relative flex min-h-[100dvh] w-full flex-col overflow-x-clip bg-[#070D1A] text-slate-50">
      {/* Matching restrained atmospheric arena backdrop */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div
          className="absolute -top-44 left-[8%] h-[540px] w-[700px] rounded-full opacity-[0.2]"
          style={{
            background: 'radial-gradient(closest-side, #1D4ED8 0%, transparent 72%)',
          }}
        />
        <div
          className="absolute -bottom-44 right-[4%] h-[480px] w-[600px] rounded-full opacity-[0.13]"
          style={{
            background: 'radial-gradient(closest-side, #B91C1C 0%, transparent 72%)',
          }}
        />
        <div className="pb-arena-grid absolute inset-0" />
      </div>

      {/* Consistent single-row top bar */}
      <header className="relative z-10 w-full">
        <div className="mx-auto flex h-14 max-w-[1240px] items-center justify-between gap-4 px-5 sm:h-[68px] sm:px-8 lg:h-[76px] lg:px-10 xl:px-12">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-300 transition-colors duration-150 hover:bg-slate-800/60 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 whitespace-nowrap shrink-0"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2.25} />
            <span>Back</span>
          </button>

          <BrandMark />
        </div>
        <div
          aria-hidden="true"
          className="h-px w-full bg-gradient-to-r from-transparent via-slate-700/45 to-transparent"
        />
      </header>

      {/* Main Push-Up Counter & Pose Detection stage */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-5 py-6 sm:px-8 sm:py-9">
        <section
          aria-labelledby="pose-camera-title"
          className="relative w-full max-w-[1120px] pb-animate-fade-up"
        >
          {/* Precision corner ticks matching existing PushBattle AI frames */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-1.5 -left-1.5 z-20 h-5 w-5 border-t border-l border-blue-500/70 sm:-top-2 sm:-left-2 sm:h-6 sm:w-6"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-1.5 -right-1.5 z-20 h-5 w-5 border-b border-r border-red-600/65 sm:-bottom-2 sm:-right-2 sm:h-6 sm:w-6"
          />

          <div className="relative overflow-hidden rounded-xl border border-slate-700/50 bg-[#0B1426]/95 px-4 py-6 shadow-[0_24px_64px_-24px_rgba(0,0,0,0.75)] sm:px-8 sm:py-8">
            {/* Restrained blue/red hairline accents */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-blue-500/75 via-blue-400/20 to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-slate-500/25 to-red-600/65"
            />

            {/* Screen heading */}
            <div className="flex flex-col items-center text-center sm:flex-row sm:items-end sm:justify-between sm:text-left">
              <div>
                <div className="flex items-center justify-center gap-2 text-xs font-medium tracking-[0.02em] text-slate-400 sm:justify-start">
                  <span>AI Push-Up Counter</span>
                  <span aria-hidden="true">·</span>
                  <span>MediaPipe Pose Landmarker</span>
                </div>
                <h1
                  id="pose-camera-title"
                  className="mt-1.5 font-display text-[clamp(2rem,4.5vw,2.75rem)] font-bold leading-none tracking-[0.03em] text-slate-50"
                >
                  Pose Detection & Counter
                </h1>
              </div>

              <span className="mt-2 text-xs text-slate-400 sm:mt-0 sm:pb-1">
                On-device processing only
              </span>
            </div>

            {/* Responsive 2-column desktop stage: Camera + Live Counter Rail */}
            <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start lg:gap-7">
              {/* Left column: Camera feed + controls */}
              <div className="flex flex-col">
                <div className="relative overflow-hidden rounded-lg bg-[#050914] aspect-[4/3] sm:aspect-video w-full">
                  <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    className={`h-full w-full -scale-x-100 object-contain transition-opacity duration-300 ${
                      showLiveMedia ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                  <canvas
                    ref={canvasRef}
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 h-full w-full -scale-x-100 object-contain transition-opacity duration-200 ${
                      isActive ? 'opacity-100' : 'opacity-0'
                    }`}
                  />

                  {/* Idle state overlay */}
                  {status === 'idle' && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-800/70 text-blue-400">
                        <Camera aria-hidden="true" className="h-6 w-6" strokeWidth={2} />
                      </div>
                      <p className="mt-4 text-base font-semibold text-slate-100">
                        Ready to track push-ups
                      </p>
                      <p className="mt-1.5 max-w-[40ch] text-sm leading-relaxed text-slate-400">
                        Position your device from the side so your shoulder, elbow, wrist, hip, and ankle are visible.
                      </p>
                    </div>
                  )}

                  {/* Loading state overlay */}
                  {isLoading && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="absolute inset-0 flex flex-col items-center justify-center bg-[#050914]/75 px-6 text-center backdrop-blur-[2px]"
                    >
                      <Loader2
                        aria-hidden="true"
                        className="h-8 w-8 animate-spin text-blue-400 motion-reduce:animate-none"
                        strokeWidth={2.25}
                      />
                      <p className="mt-4 text-base font-semibold text-slate-100">
                        {status === 'requesting-camera'
                          ? 'Requesting camera permission'
                          : 'Loading pose model'}
                      </p>
                      <p className="mt-1.5 max-w-[36ch] text-sm text-slate-300/90">
                        {status === 'requesting-camera'
                          ? 'Approve the browser prompt to start the live preview.'
                          : 'Initializing MediaPipe Pose Landmarker on your device.'}
                      </p>
                    </div>
                  )}

                  {/* Error state overlay */}
                  {status === 'error' && error && (
                    <div
                      role="alert"
                      className="absolute inset-0 flex flex-col items-center justify-center bg-[#070D1A]/95 px-6 text-center"
                    >
                      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-red-950/60 text-red-400">
                        <AlertTriangle aria-hidden="true" className="h-6 w-6" strokeWidth={2} />
                      </div>
                      <p className="mt-4 text-base font-semibold text-slate-100">{error.title}</p>
                      <p className="mt-1.5 max-w-[40ch] text-sm leading-relaxed text-slate-300/90">
                        {error.message}
                      </p>
                      {error.detail && (
                        <p className="mt-2 max-w-[44ch] break-words font-mono text-[11px] text-slate-400/90">
                          {error.detail}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => void startCamera()}
                        className="mt-5 inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-blue-400/35 bg-gradient-to-b from-[#2E6EF2] to-[#1D4ED8] px-6 py-2.5 text-sm font-semibold text-white transition-all duration-150 hover:from-[#3B7BFA] hover:to-[#2256E6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 whitespace-nowrap"
                      >
                        <RotateCcw aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2.25} />
                        <span>Retry</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Camera status & primary camera button */}
                <div className="mt-4 flex flex-col items-center justify-between gap-4 sm:flex-row">
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex items-center gap-2.5 text-sm font-medium"
                  >
                    {isActive ? (
                      detection.isPersonDetected ? (
                        <>
                          <UserCheck
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0 text-blue-400"
                            strokeWidth={2.25}
                          />
                          <span className="text-slate-100">Person Detected</span>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span className="text-xs font-normal text-slate-400 tabular-nums">
                            {detection.landmarkCount} landmarks
                          </span>
                        </>
                      ) : (
                        <>
                          <UserX
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0 text-red-400"
                            strokeWidth={2.25}
                          />
                          <span className="text-slate-300">No Person Detected</span>
                        </>
                      )
                    ) : isLoading ? (
                      <>
                        <Loader2
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0 animate-spin text-blue-400 motion-reduce:animate-none"
                          strokeWidth={2.25}
                        />
                        <span className="text-slate-300">Starting camera…</span>
                      </>
                    ) : (
                      <span className="text-slate-400">Camera stopped</span>
                    )}
                  </div>

                  <div className="flex w-full justify-center sm:w-auto sm:justify-end">
                    {isActive || isLoading ? (
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="inline-flex min-h-[46px] w-full max-w-[260px] cursor-pointer items-center justify-center gap-2.5 rounded-lg border border-red-500/40 bg-red-950/40 px-6 py-2.5 text-sm font-semibold text-red-200 transition-all duration-150 hover:border-red-400/60 hover:bg-red-900/50 hover:text-white active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B1426] sm:w-auto whitespace-nowrap shrink-0"
                      >
                        <CameraOff aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2.25} />
                        <span>Stop Camera</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void startCamera()}
                        className="pb-btn-sheen group relative inline-flex min-h-[46px] w-full max-w-[260px] cursor-pointer items-center justify-center gap-2.5 overflow-hidden rounded-lg border border-blue-400/35 bg-gradient-to-b from-[#2E6EF2] to-[#1D4ED8] px-7 py-2.5 text-sm font-semibold text-white shadow-[0_10px_28px_-12px_rgba(37,99,235,0.55),inset_0_1px_0_rgba(255,255,255,0.22)] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-blue-300/55 hover:from-[#3B7BFA] hover:to-[#2256E6] active:translate-y-0 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B1426] sm:w-auto whitespace-nowrap shrink-0"
                      >
                        <Camera aria-hidden="true" className="h-4 w-4 shrink-0 text-blue-100" strokeWidth={2.25} />
                        <span>Start Camera</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Right column: Prominent live push-up counter, feedback, debug metrics & reset */}
              <aside
                aria-label="Live Push-Up Counter"
                className="flex flex-col border-t border-slate-800/80 pt-5 lg:border-t-0 lg:border-l lg:border-slate-800/80 lg:pt-0 lg:pl-7"
              >
                {/* Prominent counter readout */}
                <div className="flex items-center justify-between lg:flex-col lg:items-start">
                  <div>
                    <p className="text-xs font-medium tracking-[0.04em] text-slate-400">
                      Push-Up Count
                    </p>
                    <p
                      aria-live="polite"
                      className="mt-1 font-display text-[clamp(3.75rem,7vw,5.25rem)] font-bold leading-[0.88] tracking-[0.02em] text-slate-50 tabular-nums"
                    >
                      {metrics.count}
                    </p>
                  </div>

                  {/* Form feedback status */}
                  <div className="flex flex-col items-end text-right lg:mt-4 lg:w-full lg:items-start lg:text-left">
                    <span className="text-xs font-medium text-slate-400">Form Feedback</span>
                    <div
                      role="status"
                      aria-live="polite"
                      className={`mt-1.5 inline-flex items-center gap-1.5 text-sm font-semibold ${feedbackStyle.textClass}`}
                    >
                      {metrics.feedback ? (
                        <>
                          {feedbackStyle.isPositive ? (
                            <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2.25} />
                          ) : (
                            <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2.25} />
                          )}
                          <span>{metrics.feedback}</span>
                        </>
                      ) : (
                        <span className="font-normal text-slate-500">Waiting for pose</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Reset Counter button */}
                <button
                  type="button"
                  onClick={resetCounter}
                  className="mt-5 inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-600/60 bg-slate-900/50 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors duration-150 hover:border-blue-400/60 hover:bg-slate-800/70 hover:text-white active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 whitespace-nowrap"
                >
                  <RotateCcw aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2.1} />
                  <span>Reset Counter</span>
                </button>

                {/* Live debug telemetry rows (clean unboxed hairlines) */}
                <div className="mt-6 border-t border-slate-800/80 pt-4">
                  <p className="text-xs font-medium text-slate-400">Live Angles & State</p>
                  <dl className="mt-3 divide-y divide-slate-800/70 text-sm">
                    <div className="flex items-center justify-between py-2">
                      <dt className="text-slate-400">State</dt>
                      <dd className="font-medium text-slate-100">{PHASE_LABELS[metrics.phase]}</dd>
                    </div>
                    <div className="flex items-center justify-between py-2">
                      <dt className="text-slate-400">Elbow Angle</dt>
                      <dd className="font-mono font-medium text-blue-300 tabular-nums">
                        {formatAngle(metrics.elbowAngleDeg)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2">
                      <dt className="text-slate-400">Body Alignment</dt>
                      <dd
                        className={`font-mono font-medium tabular-nums ${
                          metrics.isAligned === false
                            ? 'text-red-300'
                            : metrics.isAligned === true
                              ? 'text-slate-100'
                              : 'text-slate-500'
                        }`}
                      >
                        {formatAngle(metrics.bodyLineAngleDeg)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2">
                      <dt className="text-slate-400">Lowest Elbow</dt>
                      <dd className="font-mono font-medium text-slate-200 tabular-nums">
                        {formatAngle(metrics.lowestElbowAngleDeg)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2">
                      <dt className="text-slate-400">Side Tracked</dt>
                      <dd className="font-medium capitalize text-slate-200">
                        {metrics.trackedSide === 'none' ? '—' : metrics.trackedSide}
                      </dd>
                    </div>
                    {delegate && (
                      <div className="flex items-center justify-between py-2">
                        <dt className="text-slate-400">Runtime</dt>
                        <dd className="font-mono text-xs font-medium text-slate-300">{delegate}</dd>
                      </div>
                    )}
                  </dl>
                </div>

                {/* Collapsible threshold tuning panel for testing & debugging */}
                <div className="mt-4 border-t border-slate-800/80 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowThresholds((prev) => !prev)}
                    aria-expanded={showThresholds}
                    className="flex min-h-[40px] w-full cursor-pointer items-center justify-between rounded-lg px-1 text-xs font-medium text-slate-300 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                  >
                    <span className="inline-flex items-center gap-2">
                      <SlidersHorizontal aria-hidden="true" className="h-3.5 w-3.5 text-blue-400" />
                      <span>Detection Thresholds</span>
                    </span>
                    {showThresholds ? (
                      <ChevronUp aria-hidden="true" className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronDown aria-hidden="true" className="h-4 w-4 text-slate-400" />
                    )}
                  </button>

                  {showThresholds && (
                    <div className="mt-3 space-y-4 text-xs">
                      <label className="block">
                        <div className="flex items-center justify-between text-slate-300">
                          <span>Top Elbow Angle</span>
                          <span className="font-mono text-blue-300 tabular-nums">
                            ≥ {thresholds.topElbowAngleDeg}°
                          </span>
                        </div>
                        <input
                          type="range"
                          min={135}
                          max={175}
                          step={1}
                          value={thresholds.topElbowAngleDeg}
                          onChange={(e) =>
                            updateThresholds({ topElbowAngleDeg: Number(e.target.value) })
                          }
                          className="mt-1.5 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-700 accent-blue-500"
                        />
                      </label>

                      <label className="block">
                        <div className="flex items-center justify-between text-slate-300">
                          <span>Bottom Elbow Angle</span>
                          <span className="font-mono text-blue-300 tabular-nums">
                            ≤ {thresholds.bottomElbowAngleDeg}°
                          </span>
                        </div>
                        <input
                          type="range"
                          min={65}
                          max={120}
                          step={1}
                          value={thresholds.bottomElbowAngleDeg}
                          onChange={(e) =>
                            updateThresholds({ bottomElbowAngleDeg: Number(e.target.value) })
                          }
                          className="mt-1.5 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-700 accent-blue-500"
                        />
                      </label>

                      <label className="block">
                        <div className="flex items-center justify-between text-slate-300">
                          <span>Body Alignment Min</span>
                          <span className="font-mono text-blue-300 tabular-nums">
                            ≥ {thresholds.bodyAlignmentMinDeg}°
                          </span>
                        </div>
                        <input
                          type="range"
                          min={125}
                          max={172}
                          step={1}
                          value={thresholds.bodyAlignmentMinDeg}
                          onChange={(e) =>
                            updateThresholds({ bodyAlignmentMinDeg: Number(e.target.value) })
                          }
                          className="mt-1.5 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-700 accent-blue-500"
                        />
                      </label>

                      <label className="block">
                        <div className="flex items-center justify-between text-slate-300">
                          <span>Misalignment Hold</span>
                          <span className="font-mono text-blue-300 tabular-nums">
                            {thresholds.misalignmentConfirmMs} ms
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={800}
                          step={50}
                          value={thresholds.misalignmentConfirmMs}
                          onChange={(e) =>
                            updateThresholds({ misalignmentConfirmMs: Number(e.target.value) })
                          }
                          className="mt-1.5 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-700 accent-blue-500"
                        />
                      </label>

                      <button
                        type="button"
                        onClick={resetThresholds}
                        className="w-full cursor-pointer rounded-md border border-slate-700/70 py-1.5 text-center text-xs font-medium text-slate-300 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                      >
                        Reset Defaults
                      </button>
                    </div>
                  )}
                </div>
              </aside>
            </div>

            {/* Honest privacy & accuracy notice */}
            <p className="mt-6 border-t border-slate-800/80 pt-4 text-center text-xs leading-relaxed text-slate-400/90">
              Processed locally on your device — camera footage is never uploaded. Rep counting accuracy depends on lighting, body visibility, and camera angle.
            </p>
          </div>
        </section>
      </main>

      {/* Consistent quiet footer */}
      <footer className="relative z-10 w-full pb-[env(safe-area-inset-bottom)]">
        <div
          aria-hidden="true"
          className="h-px w-full bg-gradient-to-r from-transparent via-slate-800/70 to-transparent"
        />
        <div className="mx-auto flex h-12 max-w-[1240px] items-center justify-center px-5 text-xs text-slate-500 sm:h-14 sm:justify-between sm:px-8 lg:px-10 xl:px-12">
          <span className="whitespace-nowrap">© 2026 PushBattle AI</span>
          <span className="hidden whitespace-nowrap text-slate-500/80 sm:inline">
            Head-to-Head Push-Up Arena
          </span>
        </div>
      </footer>
    </div>
  );
}
