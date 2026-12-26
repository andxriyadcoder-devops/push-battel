import type { PushUpThresholds } from './types';

/**
 * Default biomechanical thresholds for push-up repetition detection.
 * Values can be adjusted at runtime during browser testing.
 */
export const DEFAULT_PUSH_UP_THRESHOLDS: PushUpThresholds = {
  minLandmarkVisibility: 0.45,
  topElbowAngleDeg: 155,
  bottomElbowAngleDeg: 95,
  descentTriggerAngleDeg: 142,
  ascentTriggerAngleDeg: 112,
  partialLowReturnMarginDeg: 4,
  incompleteExtensionMinRiseDeg: 12,
  bodyAlignmentMinDeg: 150,
  angleSmoothingAlpha: 0.38,
  stateHoldFrames: 2,
  stateConfirmMs: 45,
  misalignmentConfirmMs: 250,
  dropoutTimeoutMs: 450,
  minRepDurationMs: 450,
  maxRepDurationMs: 12000,
};

/**
 * Keeps derived trigger angles safely consistent whenever a user adjusts
 * top, bottom, or timing thresholds in the debug panel.
 */
export function normalizePushUpThresholds(
  base: PushUpThresholds,
  overrides: Partial<PushUpThresholds>,
): PushUpThresholds {
  const topElbowAngleDeg = clamp(overrides.topElbowAngleDeg ?? base.topElbowAngleDeg, 130, 178);
  const bottomElbowAngleDeg = clamp(
    overrides.bottomElbowAngleDeg ?? base.bottomElbowAngleDeg,
    60,
    Math.min(125, topElbowAngleDeg - 20),
  );
  const bodyAlignmentMinDeg = clamp(
    overrides.bodyAlignmentMinDeg ?? base.bodyAlignmentMinDeg,
    120,
    175,
  );
  const misalignmentConfirmMs = clamp(
    overrides.misalignmentConfirmMs ?? base.misalignmentConfirmMs,
    0,
    1500,
  );
  const dropoutTimeoutMs = clamp(
    overrides.dropoutTimeoutMs ?? base.dropoutTimeoutMs,
    100,
    3000,
  );
  const stateConfirmMs = clamp(overrides.stateConfirmMs ?? base.stateConfirmMs, 0, 500);

  return {
    ...base,
    ...overrides,
    topElbowAngleDeg,
    bottomElbowAngleDeg,
    descentTriggerAngleDeg: Math.round(
      Math.max(bottomElbowAngleDeg + 18, topElbowAngleDeg - 13),
    ),
    ascentTriggerAngleDeg: Math.round(
      Math.min(topElbowAngleDeg - 18, bottomElbowAngleDeg + 17),
    ),
    bodyAlignmentMinDeg,
    misalignmentConfirmMs,
    dropoutTimeoutMs,
    stateConfirmMs,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
