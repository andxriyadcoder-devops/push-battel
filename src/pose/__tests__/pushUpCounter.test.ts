import { describe, expect, it } from 'vitest';
import { normalizePushUpThresholds } from '../pushUpConfig';
import { PushUpCounter } from '../pushUpCounter';
import { POSE_LANDMARK_INDEX, type FrameDimensions, type PushUpMetrics } from '../types';

const FRAME_16_9: FrameDimensions = { width: 1280, height: 720 };

interface PoseSpec {
  elbowDeg: number;
  bodyDeg?: number;
  side?: 'left' | 'right';
  includeAlignment?: boolean;
  visibility?: number;
  frame?: FrameDimensions;
}

function makePose({
  elbowDeg,
  bodyDeg = 175,
  side = 'left',
  includeAlignment = true,
  visibility = 0.99,
  frame = FRAME_16_9,
}: PoseSpec) {
  const lms = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0 }));

  const shoulderPx = { x: 520, y: 260 };
  const elbowPx = { x: 520, y: 400 };
  const armLen = 140;
  const rad = (elbowDeg * Math.PI) / 180;
  const wristPx = {
    x: elbowPx.x + Math.sin(rad) * armLen,
    y: elbowPx.y - Math.cos(rad) * armLen,
  };

  const hipPx = { x: 760, y: 260 };
  const legLen = 240;
  const bodyRad = (bodyDeg * Math.PI) / 180;
  const anklePx = {
    x: hipPx.x - Math.cos(bodyRad) * legLen,
    y: hipPx.y + Math.sin(bodyRad) * legLen,
  };

  const toNorm = (p: { x: number; y: number }, v = visibility) => ({
    x: p.x / frame.width,
    y: p.y / frame.height,
    z: 0,
    visibility: v,
  });

  const isLeft = side === 'left';
  lms[isLeft ? POSE_LANDMARK_INDEX.LEFT_SHOULDER : POSE_LANDMARK_INDEX.RIGHT_SHOULDER] =
    toNorm(shoulderPx);
  lms[isLeft ? POSE_LANDMARK_INDEX.LEFT_ELBOW : POSE_LANDMARK_INDEX.RIGHT_ELBOW] = toNorm(elbowPx);
  lms[isLeft ? POSE_LANDMARK_INDEX.LEFT_WRIST : POSE_LANDMARK_INDEX.RIGHT_WRIST] = toNorm(wristPx);

  if (includeAlignment) {
    lms[isLeft ? POSE_LANDMARK_INDEX.LEFT_HIP : POSE_LANDMARK_INDEX.RIGHT_HIP] = toNorm(hipPx);
    lms[isLeft ? POSE_LANDMARK_INDEX.LEFT_ANKLE : POSE_LANDMARK_INDEX.RIGHT_ANKLE] =
      toNorm(anklePx);
  }

  return lms;
}

function createFeeder(counter: PushUpCounter, stepMs = 50) {
  let t = 0;
  return {
    feed(spec: PoseSpec, frames: number): PushUpMetrics {
      let snap = counter.getSnapshot();
      for (let i = 0; i < frames; i += 1) {
        t += stepMs;
        snap = counter.processFrame(makePose(spec), t, spec.frame ?? FRAME_16_9);
      }
      return snap;
    },
    miss(frames: number, dt = stepMs): PushUpMetrics {
      let snap = counter.getSnapshot();
      for (let i = 0; i < frames; i += 1) {
        t += dt;
        snap = counter.processMissingFrame(t);
      }
      return snap;
    },
    advance(ms: number) {
      t += ms;
    },
    getTime: () => t,
  };
}

describe('PushUpCounter state machine', () => {
  it('counts valid complete repetitions starting straight from plank top (no standing start)', () => {
    const counter = new PushUpCounter();
    const f = createFeeder(counter, 50);

    f.feed({ elbowDeg: 170, bodyDeg: 175 }, 6);
    f.feed({ elbowDeg: 130, bodyDeg: 175 }, 4);
    f.feed({ elbowDeg: 82, bodyDeg: 175 }, 8);
    const rep1 = f.feed({ elbowDeg: 170, bodyDeg: 175 }, 10);

    expect(rep1.count).toBe(1);
    expect(rep1.feedback).toBe('Good Form');
    expect(rep1.phase).toBe('top');

    // Second complete rep should increment cleanly without duplicate counts
    f.feed({ elbowDeg: 130, bodyDeg: 175 }, 4);
    f.feed({ elbowDeg: 80, bodyDeg: 175 }, 8);
    const rep2 = f.feed({ elbowDeg: 170, bodyDeg: 175 }, 10);

    expect(rep2.count).toBe(2);
    expect(rep2.feedback).toBe('Good Form');
  });

  it('rejects partial repetitions and shows Go Lower', () => {
    const counter = new PushUpCounter();
    const f = createFeeder(counter, 50);

    f.feed({ elbowDeg: 170, bodyDeg: 175 }, 6);
    f.feed({ elbowDeg: 118, bodyDeg: 175 }, 8);
    const snap = f.feed({ elbowDeg: 170, bodyDeg: 175 }, 10);

    expect(snap.count).toBe(0);
    expect(snap.feedback).toBe('Go Lower');
  });

  it('rejects incomplete top extension, resets lowestElbowAngleInAttempt, and shows Extend Your Arms', () => {
    const counter = new PushUpCounter();
    const f = createFeeder(counter, 50);

    f.feed({ elbowDeg: 170, bodyDeg: 175 }, 6);
    f.feed({ elbowDeg: 75, bodyDeg: 175 }, 10);
    f.feed({ elbowDeg: 138, bodyDeg: 175 }, 8);
    const droppedBack = f.feed({ elbowDeg: 90, bodyDeg: 175 }, 8);

    expect(droppedBack.count).toBe(0);
    expect(droppedBack.feedback).toBe('Extend Your Arms');
    expect(droppedBack.phase).toBe('bottom');
    // lowestElbowAngleInAttempt must have been reset on re-entry rather than staying stuck at ~75°
    expect(droppedBack.lowestElbowAngleDeg).not.toBeNull();
    expect(droppedBack.lowestElbowAngleDeg!).toBeGreaterThan(80);

    // Properly extending arms afterwards completes exactly 1 valid rep
    const completed = f.feed({ elbowDeg: 170, bodyDeg: 175 }, 12);
    expect(completed.count).toBe(1);
    expect(completed.feedback).toBe('Good Form');
  });

  it('rejects sustained invalid body alignment with Body Alignment Incorrect', () => {
    const counter = new PushUpCounter();
    const f = createFeeder(counter, 50);

    f.feed({ elbowDeg: 170, bodyDeg: 175 }, 6);
    f.feed({ elbowDeg: 130, bodyDeg: 125 }, 6); // 300ms misaligned > 250ms default
    f.feed({ elbowDeg: 82, bodyDeg: 125 }, 8);
    const snap = f.feed({ elbowDeg: 170, bodyDeg: 125 }, 10);

    expect(snap.count).toBe(0);
    expect(snap.isAligned).toBe(false);
    expect(snap.feedback).toBe('Body Alignment Incorrect');
  });

  it('applies temporal hysteresis so a single noisy misaligned frame does not reject a valid rep', () => {
    const counter = new PushUpCounter();
    const f = createFeeder(counter, 50);

    f.feed({ elbowDeg: 170, bodyDeg: 175 }, 6);
    f.feed({ elbowDeg: 120, bodyDeg: 175 }, 4);
    // Single noisy frame with bad body alignment (50ms << 250ms confirm threshold)
    f.feed({ elbowDeg: 90, bodyDeg: 120 }, 1);
    f.feed({ elbowDeg: 80, bodyDeg: 175 }, 8);
    const snap = f.feed({ elbowDeg: 170, bodyDeg: 175 }, 10);

    expect(snap.count).toBe(1);
    expect(snap.feedback).toBe('Good Form');
  });

  it('reports Alignment Unverified and never counts reps when hip or ankle landmarks are missing', () => {
    const counter = new PushUpCounter();
    const f = createFeeder(counter, 50);

    const idleSnap = f.feed({ elbowDeg: 170, includeAlignment: false }, 6);
    expect(idleSnap.isAligned).toBeNull();
    expect(idleSnap.feedback).toBe('Alignment Unverified');

    f.feed({ elbowDeg: 80, includeAlignment: false }, 8);
    const finished = f.feed({ elbowDeg: 170, includeAlignment: false }, 10);
    expect(finished.count).toBe(0);
    expect(finished.feedback).not.toBe('Good Form');
    expect(finished.feedback).toBe('Alignment Unverified');

    // Mid-rep alignment dropout must also reject the repetition
    f.feed({ elbowDeg: 170, bodyDeg: 175 }, 8);
    f.feed({ elbowDeg: 82, bodyDeg: 175 }, 8);
    f.feed({ elbowDeg: 120, includeAlignment: false }, 2);
    const droppedMidRep = f.feed({ elbowDeg: 170, bodyDeg: 175 }, 10);
    expect(droppedMidRep.count).toBe(0);
    expect(droppedMidRep.feedback).toBe('Alignment Unverified');
  });

  it('prevents false starts when rising from a crouched or floor-resting bent-arm position', () => {
    const counter = new PushUpCounter();
    const f = createFeeder(counter, 50);

    // Enters camera view already bent at bottom, then stands/pushes straight up
    f.feed({ elbowDeg: 78, bodyDeg: 175 }, 8);
    const stoodUp = f.feed({ elbowDeg: 172, bodyDeg: 175 }, 10);

    expect(stoodUp.count).toBe(0);
    expect(stoodUp.phase).toBe('top');
  });

  it('re-anchors EMA smoothing immediately when switching between left and right sides', () => {
    const counter = new PushUpCounter();
    const f = createFeeder(counter, 50);

    // Track left side at 170°
    const leftSnap = f.feed({ elbowDeg: 170, bodyDeg: 175, side: 'left' }, 5);
    expect(leftSnap.trackedSide).toBe('left');
    expect(leftSnap.elbowAngleDeg!).toBeCloseTo(170, 0);

    // Switch immediately to right side at 85° (must snap to ~85°, not EMA blend ~137°)
    const rightSnap = f.feed({ elbowDeg: 85, bodyDeg: 175, side: 'right' }, 1);
    expect(rightSnap.trackedSide).toBe('right');
    expect(rightSnap.elbowAngleDeg!).toBeCloseTo(85, 1);
  });

  it('prevents duplicate counting while holding extended arms at the top', () => {
    const counter = new PushUpCounter();
    const f = createFeeder(counter, 50);

    f.feed({ elbowDeg: 170, bodyDeg: 175 }, 6);
    f.feed({ elbowDeg: 80, bodyDeg: 175 }, 8);
    const completed = f.feed({ elbowDeg: 170, bodyDeg: 175 }, 40);

    expect(completed.count).toBe(1);
  });

  it('handles elapsed-time-based dropouts consistently regardless of frame count', () => {
    const counter = new PushUpCounter();
    const f = createFeeder(counter, 20); // 50fps-like intervals

    f.feed({ elbowDeg: 170, bodyDeg: 175 }, 10);
    f.feed({ elbowDeg: 80, bodyDeg: 175 }, 15);
    expect(counter.getSnapshot().phase).toBe('bottom');

    // 12 missing frames × 20ms = 240ms (< 450ms timeout) -> state stays alive!
    const briefDrop = f.miss(12, 20);
    expect(briefDrop.phase).toBe('bottom');

    // Additional 300ms missing (total 540ms >= 450ms timeout) -> resets active motion safely
    const longDrop = f.miss(1, 300);
    expect(longDrop.phase).toBe('idle');
    expect(longDrop.count).toBe(0);
  });

  it('rejects impossibly fast movements (< minRepDurationMs) and accepts slow valid reps', () => {
    const counter = new PushUpCounter();
    const fast = createFeeder(counter, 15);

    fast.feed({ elbowDeg: 170, bodyDeg: 175 }, 8);
    // Very fast down-and-up cycle under 450ms
    fast.feed({ elbowDeg: 70, bodyDeg: 175 }, 8);
    const fastEnd = fast.feed({ elbowDeg: 175, bodyDeg: 175 }, 8);
    expect(fastEnd.count).toBe(0);
    expect(fastEnd.feedback).not.toBe('Good Form');

    // Slow controlled repetition (~4.5 seconds total, well inside 12s max)
    const slowCounter = new PushUpCounter();
    const slow = createFeeder(slowCounter, 150);
    slow.feed({ elbowDeg: 170, bodyDeg: 175 }, 4);
    slow.feed({ elbowDeg: 130, bodyDeg: 175 }, 6);
    slow.feed({ elbowDeg: 82, bodyDeg: 175 }, 10);
    slow.feed({ elbowDeg: 128, bodyDeg: 175 }, 6);
    const slowEnd = slow.feed({ elbowDeg: 170, bodyDeg: 175 }, 6);
    expect(slowEnd.count).toBe(1);
    expect(slowEnd.feedback).toBe('Good Form');
  });

  it('resets counter, phase, feedback, and active attempt cleanly', () => {
    const counter = new PushUpCounter();
    const f = createFeeder(counter, 50);

    f.feed({ elbowDeg: 170, bodyDeg: 175 }, 6);
    f.feed({ elbowDeg: 80, bodyDeg: 175 }, 8);
    const rep = f.feed({ elbowDeg: 170, bodyDeg: 175 }, 10);
    expect(rep.count).toBe(1);

    const cleared = counter.reset();
    expect(cleared.count).toBe(0);
    expect(cleared.phase).toBe('idle');
    expect(cleared.feedback).toBeNull();
    expect(cleared.elbowAngleDeg).toBeNull();
    expect(cleared.bodyLineAngleDeg).toBeNull();
    expect(cleared.lowestElbowAngleDeg).toBeNull();
    expect(cleared.isAligned).toBeNull();
  });

  it('normalizes user threshold overrides safely', () => {
    const normalized = normalizePushUpThresholds(new PushUpCounter().getThresholds(), {
      topElbowAngleDeg: 190,
      bottomElbowAngleDeg: 150,
      bodyAlignmentMinDeg: 90,
      misalignmentConfirmMs: -100,
      dropoutTimeoutMs: 99999,
    });

    expect(normalized.topElbowAngleDeg).toBe(178);
    expect(normalized.bottomElbowAngleDeg).toBeLessThanOrEqual(125);
    expect(normalized.bodyAlignmentMinDeg).toBe(120);
    expect(normalized.misalignmentConfirmMs).toBe(0);
    expect(normalized.dropoutTimeoutMs).toBe(3000);
  });
});
