import type { Color } from "./rules";
import { opposite } from "./rules";

export interface TimeControl {
  /** Initial time per side, in minutes. 0 means untimed. */
  minutes: number;
  /** Increment per move, in seconds. */
  increment: number;
}

export const UNLIMITED: TimeControl = { minutes: 0, increment: 0 };

export const isUnlimited = (tc: TimeControl): boolean => tc.minutes <= 0;

export function formatTimeControl(tc: TimeControl): string {
  if (isUnlimited(tc)) return "Unlimited";
  return `${tc.minutes}+${tc.increment}`;
}

export interface ClockState {
  /** Milliseconds left for each side. */
  remaining: Record<Color, number>;
  /** The side whose clock is currently counting down, or null if paused. */
  running: Color | null;
  /** Timestamp (ms) at which `remaining[running]` was last updated. */
  lastTs: number | null;
  /** Increment, in milliseconds, granted when a side's clock is stopped. */
  increment: number;
  /** Untimed game: nothing ever runs. */
  unlimited: boolean;
}

export function createClock(tc: TimeControl): ClockState {
  const ms = Math.max(0, tc.minutes) * 60_000;
  return {
    remaining: { w: ms, b: ms },
    running: null,
    lastTs: null,
    increment: Math.max(0, tc.increment) * 1000,
    unlimited: isUnlimited(tc),
  };
}

/** Brings `remaining` up to date at time `now`. Never goes below zero. */
export function tickClock(clock: ClockState, now: number): ClockState {
  if (clock.running === null || clock.lastTs === null) return clock;
  const elapsed = Math.max(0, now - clock.lastTs);
  const side = clock.running;
  return {
    ...clock,
    remaining: {
      ...clock.remaining,
      [side]: Math.max(0, clock.remaining[side] - elapsed),
    },
    lastTs: now,
  };
}

/** The side that has run out of time, if any. */
export function flaggedSide(clock: ClockState): Color | null {
  if (clock.unlimited || clock.running === null) return null;
  return clock.remaining[clock.running] <= 0 ? clock.running : null;
}

/** Starts the clock for `side` (no-op if untimed or already running). */
export function startClock(clock: ClockState, side: Color, now: number): ClockState {
  if (clock.unlimited || clock.running !== null) return clock;
  return { ...clock, running: side, lastTs: now };
}

/** Stops the running side (granting its increment) and starts the other side. */
export function switchClock(clock: ClockState, now: number): ClockState {
  if (clock.unlimited || clock.running === null) return clock;
  const ticked = tickClock(clock, now);
  const stopped = ticked.running as Color;
  return {
    ...ticked,
    remaining: {
      ...ticked.remaining,
      [stopped]: ticked.remaining[stopped] + ticked.increment,
    },
    running: opposite(stopped),
    lastTs: now,
  };
}

/** Pauses the clock (used when the game ends). */
export function stopClock(clock: ClockState, now: number): ClockState {
  const ticked = tickClock(clock, now);
  return { ...ticked, running: null, lastTs: null };
}

/** Formats milliseconds as m:ss, or s.t below ten seconds. */
export function formatClock(ms: number): string {
  const clamped = Math.max(0, ms);
  if (clamped < 10_000) {
    const tenths = Math.floor(clamped / 100);
    return `0:${String(Math.floor(tenths / 10)).padStart(2, "0")}.${tenths % 10}`;
  }
  const totalSeconds = Math.ceil(clamped / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const ss = String(seconds).padStart(2, "0");
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, "0")}:${ss}`;
  return `${minutes}:${ss}`;
}

/** Time left for `side` as it would be displayed at `now`, without mutating state. */
export function remainingAt(clock: ClockState, side: Color, now: number): number {
  if (clock.running !== side || clock.lastTs === null) return clock.remaining[side];
  return Math.max(0, clock.remaining[side] - Math.max(0, now - clock.lastTs));
}
