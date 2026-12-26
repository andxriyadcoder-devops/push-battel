import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { averageLandmarkVisibility, calculateAngleDeg, isLandmarkReliable } from './geometry';
import { DEFAULT_PUSH_UP_THRESHOLDS, normalizePushUpThresholds } from './pushUpConfig';
import {
  POSE_LANDMARK_INDEX,
  type FrameDimensions,
  type PushUpFeedback,
  type PushUpMetrics,
  type PushUpPhase,
  type PushUpThresholds,
  type TrackedBodySide,
} from './types';

interface SideAngles {
  side: 'left' | 'right';
  elbowAngleDeg: number;
  bodyLineAngleDeg: number | null;
  armVisibility: number;
  alignmentVisibility: number;
}

/**
 * Deterministic push-up movement state machine decoupled from UI and rendering.
 *
 * Movement cycle:
 *   idle -> top (verified aligned plank start, no standing required)
 *        -> descending -> bottom -> ascending -> top (+1 rep)
 *
 * Guards:
 *   - Computes joint angles in video-frame pixel coordinates to avoid aspect-ratio skew.
 *   - Requires verified shoulder-hip-ankle alignment before reporting "Good Form" or counting a rep.
 *   - Emits "Alignment Unverified" whenever required alignment landmarks are missing.
 *   - Applies configurable temporal hysteresis so a single noisy frame does not reject a valid rep.
 *   - Re-anchors EMA smoothing immediately when switching between left and right sides.
 *   - Prevents false starts from crouched or floor-resting bent-arm positions.
 *   - Uses elapsed-time dropout handling so behavior is consistent across 15fps–60fps cameras.
 */
export class PushUpCounter {
  private thresholds: PushUpThresholds;
  private count = 0;
  private phase: PushUpPhase = 'idle';
  private feedback: PushUpFeedback | null = null;
  private feedbackStickyUntilMs = 0;

  private smoothedElbowAngleDeg: number | null = null;
  private smoothedBodyLineAngleDeg: number | null = null;
  private lowestElbowAngleInAttempt: number | null = null;
  private highestElbowAngleInAscending: number | null = null;

  private isAligned: boolean | null = null;
  private confirmedMisaligned = false;
  private misalignmentStartedAtMs: number | null = null;

  private trackedSide: TrackedBodySide = 'none';
  private hasValidPose = false;

  private reachedBottom = false;
  private enteredBottomFromIncompleteAscent = false;
  private sawConfirmedMisalignmentInAttempt = false;
  private sawUnverifiedAlignmentInAttempt = false;
  private attemptStartedAtMs = 0;

  private topConfirmFrames = 0;
  private topConfirmSinceMs: number | null = null;
  private bottomConfirmFrames = 0;
  private bottomConfirmSinceMs: number | null = null;

  private lostSinceMs: number | null = null;

  constructor(initialThresholds: PushUpThresholds = DEFAULT_PUSH_UP_THRESHOLDS) {
    this.thresholds = { ...initialThresholds };
  }

  public getThresholds(): PushUpThresholds {
    return { ...this.thresholds };
  }

  public updateThresholds(overrides: Partial<PushUpThresholds>): PushUpThresholds {
    this.thresholds = normalizePushUpThresholds(this.thresholds, overrides);
    return this.getThresholds();
  }

  /** Resets completed rep count and all active movement state. */
  public reset(): PushUpMetrics {
    this.count = 0;
    this.resetMotionState();
    this.feedback = null;
    this.feedbackStickyUntilMs = 0;
    return this.getSnapshot();
  }

  /** Clears transient motion/tracking state while preserving the accumulated count. */
  public resetMotionState(): PushUpMetrics {
    this.phase = 'idle';
    this.smoothedElbowAngleDeg = null;
    this.smoothedBodyLineAngleDeg = null;
    this.lowestElbowAngleInAttempt = null;
    this.highestElbowAngleInAscending = null;
    this.isAligned = null;
    this.confirmedMisaligned = false;
    this.misalignmentStartedAtMs = null;
    this.trackedSide = 'none';
    this.hasValidPose = false;
    this.reachedBottom = false;
    this.enteredBottomFromIncompleteAscent = false;
    this.sawConfirmedMisalignmentInAttempt = false;
    this.sawUnverifiedAlignmentInAttempt = false;
    this.attemptStartedAtMs = 0;
    this.clearTopConfirmation();
    this.clearBottomConfirmation();
    this.lostSinceMs = null;
    return this.getSnapshot();
  }

  public getSnapshot(): PushUpMetrics {
    return {
      count: this.count,
      phase: this.phase,
      feedback: this.feedback,
      elbowAngleDeg: this.smoothedElbowAngleDeg,
      bodyLineAngleDeg: this.smoothedBodyLineAngleDeg,
      lowestElbowAngleDeg: this.lowestElbowAngleInAttempt,
      isAligned: this.isAligned,
      trackedSide: this.trackedSide,
      hasValidPose: this.hasValidPose,
    };
  }

  /**
   * Handles frames where MediaPipe returned no usable pose landmarks.
   * Uses elapsed time (ms) rather than raw frame count so dropout tolerance
   * behaves consistently across different camera frame rates.
   */
  public processMissingFrame(timestampMs: number): PushUpMetrics {
    this.hasValidPose = false;

    if (this.lostSinceMs === null) {
      this.lostSinceMs = timestampMs;
    }

    if (timestampMs - this.lostSinceMs >= this.thresholds.dropoutTimeoutMs) {
      this.resetMotionState();
    }

    return this.getSnapshot();
  }

  /**
   * Evaluates a single detected pose frame in video-frame pixel space
   * and advances the push-up state machine.
   */
  public processFrame(
    landmarks: NormalizedLandmark[],
    timestampMs: number,
    frame?: FrameDimensions,
  ): PushUpMetrics {
    const selected = this.selectBestSide(landmarks, frame);

    if (!selected) {
      return this.processMissingFrame(timestampMs);
    }

    const sideChanged = this.trackedSide !== 'none' && this.trackedSide !== selected.side;

    this.lostSinceMs = null;
    this.hasValidPose = true;
    this.trackedSide = selected.side;

    // Re-anchor EMA and transient timers immediately on left/right side switches
    // so opposite arms never blend together.
    if (sideChanged) {
      this.smoothedElbowAngleDeg = selected.elbowAngleDeg;
      this.smoothedBodyLineAngleDeg = selected.bodyLineAngleDeg;
      this.misalignmentStartedAtMs = null;
      this.confirmedMisaligned = false;
      this.clearTopConfirmation();
      this.clearBottomConfirmation();
    } else {
      const alpha = this.thresholds.angleSmoothingAlpha;
      this.smoothedElbowAngleDeg =
        this.smoothedElbowAngleDeg === null
          ? selected.elbowAngleDeg
          : this.smoothedElbowAngleDeg + alpha * (selected.elbowAngleDeg - this.smoothedElbowAngleDeg);

      if (selected.bodyLineAngleDeg !== null) {
        this.smoothedBodyLineAngleDeg =
          this.smoothedBodyLineAngleDeg === null
            ? selected.bodyLineAngleDeg
            : this.smoothedBodyLineAngleDeg +
              alpha * (selected.bodyLineAngleDeg - this.smoothedBodyLineAngleDeg);
      } else {
        this.smoothedBodyLineAngleDeg = null;
      }
    }

    // Evaluate body alignment with temporal hysteresis
    if (this.smoothedBodyLineAngleDeg === null) {
      this.isAligned = null;
      this.confirmedMisaligned = false;
      this.misalignmentStartedAtMs = null;

      if (this.phase === 'descending' || this.phase === 'bottom' || this.phase === 'ascending') {
        this.sawUnverifiedAlignmentInAttempt = true;
      }
      this.setFeedback('Alignment Unverified', timestampMs, 400);
    } else {
      const angleMeetsAlignment =
        this.smoothedBodyLineAngleDeg >= this.thresholds.bodyAlignmentMinDeg;

      if (angleMeetsAlignment) {
        this.misalignmentStartedAtMs = null;
        this.confirmedMisaligned = false;
        this.isAligned = true;
      } else {
        if (this.misalignmentStartedAtMs === null) {
          this.misalignmentStartedAtMs = timestampMs;
        }
        const badDurationMs = timestampMs - this.misalignmentStartedAtMs;
        if (badDurationMs >= this.thresholds.misalignmentConfirmMs) {
          this.confirmedMisaligned = true;
          this.isAligned = false;
          if (this.phase === 'descending' || this.phase === 'bottom' || this.phase === 'ascending') {
            this.sawConfirmedMisalignmentInAttempt = true;
          }
          this.setFeedback('Body Alignment Incorrect', timestampMs, 900);
        } else {
          // Single or brief noisy frames remain under evaluation without rejecting the rep
          this.isAligned = true;
        }
      }
    }

    const elbow = this.smoothedElbowAngleDeg;
    const alignmentKnownBad = this.confirmedMisaligned;
    const alignmentUnverified = this.isAligned === null;

    // Expire stalled unfinished repetitions so the state machine never locks up
    if (
      (this.phase === 'descending' || this.phase === 'bottom' || this.phase === 'ascending') &&
      this.attemptStartedAtMs > 0 &&
      timestampMs - this.attemptStartedAtMs > this.thresholds.maxRepDurationMs
    ) {
      this.clearAttempt();
      this.phase =
        elbow >= this.thresholds.topElbowAngleDeg && this.isAligned === true ? 'top' : 'idle';
    }

    this.advanceStateMachine(elbow, alignmentKnownBad, alignmentUnverified, timestampMs);

    return this.getSnapshot();
  }

  private advanceStateMachine(
    elbow: number,
    alignmentKnownBad: boolean,
    alignmentUnverified: boolean,
    timestampMs: number,
  ): void {
    const t = this.thresholds;

    switch (this.phase) {
      case 'idle': {
        // Require a confirmed straight-arm, alignment-verified top plank position
        // before counting attempts. This prevents false reps when rising from a
        // crouch or floor-resting position while never requiring a standing start.
        if (elbow >= t.topElbowAngleDeg && this.isAligned === true && !alignmentKnownBad) {
          this.clearBottomConfirmation();
          if (this.confirmTop(timestampMs)) {
            this.phase = 'top';
            this.clearTopConfirmation();
            if (timestampMs >= this.feedbackStickyUntilMs) {
              this.feedback = 'Good Form';
            }
          }
        } else {
          this.clearTopConfirmation();
          if (alignmentUnverified) {
            this.feedback = 'Alignment Unverified';
          }
        }
        break;
      }

      case 'top': {
        if (elbow < t.descentTriggerAngleDeg) {
          this.beginAttempt(elbow, alignmentKnownBad, alignmentUnverified, timestampMs);
        } else if (this.isAligned === true && !alignmentKnownBad) {
          if (timestampMs >= this.feedbackStickyUntilMs) {
            this.feedback = 'Good Form';
          }
        }
        break;
      }

      case 'descending': {
        this.lowestElbowAngleInAttempt =
          this.lowestElbowAngleInAttempt === null
            ? elbow
            : Math.min(this.lowestElbowAngleInAttempt, elbow);

        if (elbow <= t.bottomElbowAngleDeg) {
          this.clearTopConfirmation();
          if (this.confirmBottom(timestampMs)) {
            this.clearBottomConfirmation();
            this.reachedBottom = true;
            this.highestElbowAngleInAscending = elbow;
            this.phase = 'bottom';
            if (!alignmentKnownBad && !alignmentUnverified) {
              this.setFeedback('Good Form', timestampMs, 700);
            }
          }
        } else {
          this.clearBottomConfirmation();
          // User returned upward before reaching a valid bottom position — reject rep
          if (elbow >= t.topElbowAngleDeg - t.partialLowReturnMarginDeg) {
            if (this.confirmTop(timestampMs)) {
              if (!alignmentKnownBad && !alignmentUnverified) {
                this.setFeedback('Go Lower', timestampMs, 1600);
              }
              this.clearAttempt();
              this.phase = this.isAligned === true ? 'top' : 'idle';
            }
          } else {
            this.clearTopConfirmation();
            if (!alignmentKnownBad && !alignmentUnverified && timestampMs >= this.feedbackStickyUntilMs) {
              this.feedback = 'Go Lower';
            }
          }
        }
        break;
      }

      case 'bottom': {
        this.lowestElbowAngleInAttempt =
          this.lowestElbowAngleInAttempt === null
            ? elbow
            : Math.min(this.lowestElbowAngleInAttempt, elbow);

        if (elbow > t.ascentTriggerAngleDeg) {
          this.phase = 'ascending';
          this.highestElbowAngleInAscending = elbow;
          this.clearTopConfirmation();
        }
        break;
      }

      case 'ascending': {
        this.highestElbowAngleInAscending =
          this.highestElbowAngleInAscending === null
            ? elbow
            : Math.max(this.highestElbowAngleInAscending, elbow);

        if (elbow >= t.topElbowAngleDeg) {
          if (this.confirmTop(timestampMs)) {
            const elapsedMs = timestampMs - this.attemptStartedAtMs;
            const alignmentVerifiedClean =
              this.isAligned === true &&
              !alignmentKnownBad &&
              !this.sawConfirmedMisalignmentInAttempt &&
              !this.sawUnverifiedAlignmentInAttempt;

            const minRequiredMs = this.enteredBottomFromIncompleteAscent
              ? Math.round(t.minRepDurationMs * 0.5)
              : t.minRepDurationMs;
            const validRep =
              this.reachedBottom && alignmentVerifiedClean && elapsedMs >= minRequiredMs;

            if (validRep) {
              this.count += 1;
              this.setFeedback('Good Form', timestampMs, 1200);
            } else if (this.sawUnverifiedAlignmentInAttempt || alignmentUnverified) {
              this.setFeedback('Alignment Unverified', timestampMs, 1400);
            } else if (this.sawConfirmedMisalignmentInAttempt || alignmentKnownBad) {
              this.setFeedback('Body Alignment Incorrect', timestampMs, 1600);
            } else if (elapsedMs < minRequiredMs) {
              // Fast noisy movement rejected without claiming Good Form
              this.feedback = null;
              this.feedbackStickyUntilMs = timestampMs + 700;
            }

            this.clearAttempt();
            this.phase = this.isAligned === true ? 'top' : 'idle';
          }
        } else {
          this.clearTopConfirmation();
          // User dropped back down before fully extending arms at top
          if (
            this.highestElbowAngleInAscending !== null &&
            this.highestElbowAngleInAscending >
              t.ascentTriggerAngleDeg + t.incompleteExtensionMinRiseDeg &&
            elbow <= t.bottomElbowAngleDeg
          ) {
            if (!alignmentKnownBad && !alignmentUnverified) {
              this.setFeedback('Extend Your Arms', timestampMs, 1600);
            }
            this.phase = 'bottom';
            this.enteredBottomFromIncompleteAscent = true;
            this.attemptStartedAtMs = timestampMs;
            this.lowestElbowAngleInAttempt = elbow;
            this.highestElbowAngleInAscending = elbow;
            this.sawConfirmedMisalignmentInAttempt = alignmentKnownBad;
            this.sawUnverifiedAlignmentInAttempt = alignmentUnverified;
            this.clearBottomConfirmation();
            this.clearTopConfirmation();
          } else if (
            !alignmentKnownBad &&
            !alignmentUnverified &&
            timestampMs >= this.feedbackStickyUntilMs
          ) {
            this.feedback = 'Extend Your Arms';
          }
        }
        break;
      }
    }
  }

  private confirmTop(timestampMs: number): boolean {
    if (this.topConfirmSinceMs === null) {
      this.topConfirmSinceMs = timestampMs;
    }
    this.topConfirmFrames += 1;
    return (
      this.topConfirmFrames >= this.thresholds.stateHoldFrames &&
      timestampMs - this.topConfirmSinceMs >= this.thresholds.stateConfirmMs
    );
  }

  private confirmBottom(timestampMs: number): boolean {
    if (this.bottomConfirmSinceMs === null) {
      this.bottomConfirmSinceMs = timestampMs;
    }
    this.bottomConfirmFrames += 1;
    return (
      this.bottomConfirmFrames >= this.thresholds.stateHoldFrames &&
      timestampMs - this.bottomConfirmSinceMs >= this.thresholds.stateConfirmMs
    );
  }

  private clearTopConfirmation(): void {
    this.topConfirmFrames = 0;
    this.topConfirmSinceMs = null;
  }

  private clearBottomConfirmation(): void {
    this.bottomConfirmFrames = 0;
    this.bottomConfirmSinceMs = null;
  }

  private beginAttempt(
    elbow: number,
    alignmentKnownBad: boolean,
    alignmentUnverified: boolean,
    timestampMs: number,
  ): void {
    this.phase = 'descending';
    this.reachedBottom = false;
    this.enteredBottomFromIncompleteAscent = false;
    this.sawConfirmedMisalignmentInAttempt = alignmentKnownBad;
    this.sawUnverifiedAlignmentInAttempt = alignmentUnverified;
    this.attemptStartedAtMs = timestampMs;
    this.lowestElbowAngleInAttempt = elbow;
    this.highestElbowAngleInAscending = null;
    this.clearTopConfirmation();
    this.clearBottomConfirmation();
  }

  private clearAttempt(): void {
    this.reachedBottom = false;
    this.enteredBottomFromIncompleteAscent = false;
    this.sawConfirmedMisalignmentInAttempt = false;
    this.sawUnverifiedAlignmentInAttempt = false;
    this.attemptStartedAtMs = 0;
    this.lowestElbowAngleInAttempt = null;
    this.highestElbowAngleInAscending = null;
    this.clearTopConfirmation();
    this.clearBottomConfirmation();
  }

  private setFeedback(next: PushUpFeedback, timestampMs: number, holdMs: number): void {
    this.feedback = next;
    this.feedbackStickyUntilMs = timestampMs + holdMs;
  }

  private selectBestSide(
    landmarks: NormalizedLandmark[],
    frame?: FrameDimensions,
  ): SideAngles | null {
    const left = this.readSide(landmarks, 'left', frame);
    const right = this.readSide(landmarks, 'right', frame);

    if (!left && !right) return null;
    if (left && !right) return left;
    if (right && !left) return right;

    // Slight hysteresis keeps tracking side steady when both arms are equally visible
    const preferred = this.trackedSide === 'right' ? right! : left!;
    const other = preferred.side === 'left' ? right! : left!;
    const scoreDiff =
      other.armVisibility + other.alignmentVisibility * 0.4 -
      (preferred.armVisibility + preferred.alignmentVisibility * 0.4);

    return scoreDiff > 0.08 ? other : preferred;
  }

  private readSide(
    landmarks: NormalizedLandmark[],
    side: 'left' | 'right',
    frame?: FrameDimensions,
  ): SideAngles | null {
    const minVis = this.thresholds.minLandmarkVisibility;
    const shoulder =
      landmarks[
        side === 'left'
          ? POSE_LANDMARK_INDEX.LEFT_SHOULDER
          : POSE_LANDMARK_INDEX.RIGHT_SHOULDER
      ];
    const elbow =
      landmarks[
        side === 'left' ? POSE_LANDMARK_INDEX.LEFT_ELBOW : POSE_LANDMARK_INDEX.RIGHT_ELBOW
      ];
    const wrist =
      landmarks[
        side === 'left' ? POSE_LANDMARK_INDEX.LEFT_WRIST : POSE_LANDMARK_INDEX.RIGHT_WRIST
      ];
    const hip =
      landmarks[side === 'left' ? POSE_LANDMARK_INDEX.LEFT_HIP : POSE_LANDMARK_INDEX.RIGHT_HIP];
    const ankle =
      landmarks[
        side === 'left' ? POSE_LANDMARK_INDEX.LEFT_ANKLE : POSE_LANDMARK_INDEX.RIGHT_ANKLE
      ];

    if (
      !isLandmarkReliable(shoulder, minVis) ||
      !isLandmarkReliable(elbow, minVis) ||
      !isLandmarkReliable(wrist, minVis)
    ) {
      return null;
    }

    const elbowAngleDeg = calculateAngleDeg(shoulder, elbow, wrist, frame);
    if (elbowAngleDeg === null) {
      return null;
    }

    let bodyLineAngleDeg: number | null = null;
    let alignmentVisibility = 0;

    if (isLandmarkReliable(hip, minVis) && isLandmarkReliable(ankle, minVis)) {
      bodyLineAngleDeg = calculateAngleDeg(shoulder, hip, ankle, frame);
      alignmentVisibility = averageLandmarkVisibility([shoulder, hip, ankle]);
    }

    return {
      side,
      elbowAngleDeg,
      bodyLineAngleDeg,
      armVisibility: averageLandmarkVisibility([shoulder, elbow, wrist]),
      alignmentVisibility,
    };
  }
}
