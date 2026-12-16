"use client";

import type { ClockState } from "@/lib/clock";
import { formatClock, remainingAt } from "@/lib/clock";
import type { Color } from "@/lib/rules";
import { useNow } from "./useNow";

interface Props {
  color: Color;
  name: string;
  isComputer: boolean;
  clock: ClockState;
  active: boolean;
  gameOver: boolean;
  /** Manual clock mode: the whole bar is a button that switches the clock. */
  tappable: boolean;
  onTap: () => void;
}

export function PlayerBar({
  color,
  name,
  isComputer,
  clock,
  active,
  gameOver,
  tappable,
  onTap,
}: Props) {
  const running = clock.running === color;
  const now = useNow(running);
  const ms = remainingAt(clock, color, now);
  const low = !clock.unlimited && ms < 20_000;

  const clockEl = clock.unlimited ? (
    <span className="clock clock-off" aria-label="No time limit">
      &infin;
    </span>
  ) : (
    <span
      className={["clock", running ? "clock-running" : "", low ? "clock-low" : ""].join(" ")}
      data-testid={`clock-${color}`}
      aria-label={`${color === "w" ? "White" : "Black"} clock`}
    >
      {formatClock(ms)}
    </span>
  );

  const identity = (
    <span className="player-id">
      <span className={`dot dot-${color}`} aria-hidden />
      <span className="player-name" data-testid={`name-${color}`}>
        {name}
      </span>
      {isComputer && <span className="badge">CPU</span>}
      {active && !gameOver && <span className="turn-pill">to move</span>}
    </span>
  );

  if (tappable && !gameOver) {
    const hint = clock.running === null ? "Tap to start clock" : "Tap to switch clock";
    return (
      <button
        type="button"
        className={`player-bar player-bar-tap ${running ? "player-bar-running" : ""}`}
        onClick={onTap}
        data-testid={`bar-${color}`}
        title={hint}
      >
        {identity}
        <span className="tap-hint">{hint}</span>
        {clockEl}
      </button>
    );
  }

  return (
    <div
      className={`player-bar ${running ? "player-bar-running" : ""}`}
      data-testid={`bar-${color}`}
    >
      {identity}
      {clockEl}
    </div>
  );
}
