import { describe, expect, it } from "vitest";
import {
  UNLIMITED,
  createClock,
  flaggedSide,
  formatClock,
  remainingAt,
  startClock,
  stopClock,
  switchClock,
  tickClock,
} from "./clock";

describe("clock", () => {
  it("starts idle with the full time for both sides", () => {
    const clock = createClock({ minutes: 5, increment: 3 });
    expect(clock.remaining).toEqual({ w: 300_000, b: 300_000 });
    expect(clock.running).toBeNull();
    expect(clock.increment).toBe(3000);
    expect(tickClock(clock, 10_000)).toBe(clock);
  });

  it("only counts down the running side", () => {
    let clock = startClock(createClock({ minutes: 1, increment: 0 }), "w", 1000);
    clock = tickClock(clock, 4500);
    expect(clock.remaining).toEqual({ w: 56_500, b: 60_000 });
    expect(remainingAt(clock, "w", 5500)).toBe(55_500);
    expect(remainingAt(clock, "b", 5500)).toBe(60_000);
  });

  it("switches sides, charging elapsed time and adding the increment", () => {
    let clock = startClock(createClock({ minutes: 1, increment: 2 }), "w", 0);
    clock = switchClock(clock, 10_000);
    expect(clock.running).toBe("b");
    expect(clock.remaining.w).toBe(60_000 - 10_000 + 2000);
    clock = switchClock(clock, 13_000);
    expect(clock.running).toBe("w");
    expect(clock.remaining.b).toBe(60_000 - 3000 + 2000);
  });

  it("flags a side that runs out and never goes negative", () => {
    let clock = startClock(createClock({ minutes: 1, increment: 0 }), "b", 0);
    expect(flaggedSide(tickClock(clock, 59_999))).toBeNull();
    clock = tickClock(clock, 75_000);
    expect(clock.remaining.b).toBe(0);
    expect(flaggedSide(clock)).toBe("b");
  });

  it("stops the clock", () => {
    const clock = stopClock(startClock(createClock({ minutes: 1, increment: 0 }), "w", 0), 5000);
    expect(clock.running).toBeNull();
    expect(clock.remaining.w).toBe(55_000);
  });

  it("never runs when untimed", () => {
    const clock = createClock(UNLIMITED);
    expect(clock.unlimited).toBe(true);
    expect(startClock(clock, "w", 0).running).toBeNull();
    expect(switchClock(clock, 1000)).toBe(clock);
  });

  it("formats time", () => {
    expect(formatClock(600_000)).toBe("10:00");
    expect(formatClock(65_400)).toBe("1:06");
    expect(formatClock(9_950)).toBe("0:09.9");
    expect(formatClock(0)).toBe("0:00.0");
    expect(formatClock(3_725_000)).toBe("1:02:05");
  });
});
