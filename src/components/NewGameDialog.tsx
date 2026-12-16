"use client";

import { useEffect, useRef, useState } from "react";
import { UNLIMITED, formatTimeControl, type TimeControl } from "@/lib/clock";
import { DIFFICULTIES } from "@/lib/engine";
import {
  COMPUTER_NAME,
  normalizeConfig,
  type ClockMode,
  type GameConfig,
  type GameMode,
} from "@/lib/game";
import type { Color } from "@/lib/rules";

interface Props {
  initial: GameConfig;
  onStart: (config: GameConfig) => void;
  onCancel: () => void;
}

const PRESETS: TimeControl[] = [
  { minutes: 1, increment: 0 },
  { minutes: 3, increment: 2 },
  { minutes: 5, increment: 0 },
  { minutes: 10, increment: 0 },
  { minutes: 15, increment: 10 },
  { minutes: 30, increment: 0 },
  UNLIMITED,
];

type ColorChoice = Color | "random";

const sameTc = (a: TimeControl, b: TimeControl) =>
  a.minutes === b.minutes && a.increment === b.increment;

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: Array<{ value: T; label: string; testId?: string }>;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={value === opt.value}
          className={value === opt.value ? "seg seg-on" : "seg"}
          data-testid={opt.testId}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function NewGameDialog({ initial, onStart, onCancel }: Props) {
  const [mode, setMode] = useState<GameMode>(initial.mode);
  const [colorChoice, setColorChoice] = useState<ColorChoice>(initial.playerColor);
  const [playerName, setPlayerName] = useState(
    initial.mode === "single" && initial.names[initial.playerColor] !== COMPUTER_NAME
      ? initial.names[initial.playerColor]
      : "",
  );
  const [whiteName, setWhiteName] = useState(
    initial.mode === "two" ? initial.names.w : "",
  );
  const [blackName, setBlackName] = useState(
    initial.mode === "two" ? initial.names.b : "",
  );
  const [tc, setTc] = useState<TimeControl>(initial.timeControl);
  const [customMinutes, setCustomMinutes] = useState(String(initial.timeControl.minutes || 10));
  const [customInc, setCustomInc] = useState(String(initial.timeControl.increment));
  const [isCustom, setIsCustom] = useState(!PRESETS.some((p) => sameTc(p, initial.timeControl)));
  const [clockMode, setClockMode] = useState<ClockMode>(initial.clockMode);
  const [difficulty, setDifficulty] = useState(initial.difficulty);
  const firstField = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    firstField.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const applyCustom = (minutes: string, inc: string) => {
    const m = Math.min(180, Math.max(1, Math.floor(Number(minutes) || 1)));
    const i = Math.min(180, Math.max(0, Math.floor(Number(inc) || 0)));
    setTc({ minutes: m, increment: i });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const playerColor: Color =
      colorChoice === "random" ? (Math.random() < 0.5 ? "w" : "b") : colorChoice;
    const names: Record<Color, string> =
      mode === "single"
        ? {
            w: playerColor === "w" ? playerName : COMPUTER_NAME,
            b: playerColor === "b" ? playerName : COMPUTER_NAME,
          }
        : { w: whiteName, b: blackName };
    onStart(
      normalizeConfig({
        mode,
        playerColor: mode === "single" ? playerColor : "w",
        names,
        timeControl: tc,
        clockMode: tc.minutes > 0 ? clockMode : "auto",
        difficulty,
      }),
    );
  };

  const timed = tc.minutes > 0;

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <form className="modal" onSubmit={submit} aria-label="New game" data-testid="new-game-dialog">
        <h2>New game</h2>

        <section className="field">
          <span className="field-label">Mode</span>
          <Segmented
            label="Game mode"
            value={mode}
            onChange={setMode}
            options={[
              { value: "single", label: "1 player (vs computer)", testId: "mode-single" },
              { value: "two", label: "2 players (same device)", testId: "mode-two" },
            ]}
          />
        </section>

        {mode === "single" ? (
          <>
            <section className="field">
              <label className="field-label" htmlFor="player-name">
                Your name
              </label>
              <input
                id="player-name"
                ref={firstField}
                data-testid="input-player-name"
                maxLength={20}
                placeholder="Player"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
              />
            </section>
            <section className="field">
              <span className="field-label">Play as</span>
              <Segmented
                label="Your colour"
                value={colorChoice}
                onChange={setColorChoice}
                options={[
                  { value: "w", label: "White", testId: "color-w" },
                  { value: "random", label: "Random", testId: "color-random" },
                  { value: "b", label: "Black", testId: "color-b" },
                ]}
              />
            </section>
            <section className="field">
              <label className="field-label" htmlFor="difficulty">
                Computer strength
              </label>
              <select
                id="difficulty"
                data-testid="select-difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(Number(e.target.value))}
              >
                {Object.entries(DIFFICULTIES).map(([level, d]) => (
                  <option key={level} value={level}>
                    {d.label}
                  </option>
                ))}
              </select>
            </section>
          </>
        ) : (
          <div className="field-row">
            <section className="field">
              <label className="field-label" htmlFor="white-name">
                White player
              </label>
              <input
                id="white-name"
                ref={firstField}
                data-testid="input-white-name"
                maxLength={20}
                placeholder="White"
                value={whiteName}
                onChange={(e) => setWhiteName(e.target.value)}
              />
            </section>
            <section className="field">
              <label className="field-label" htmlFor="black-name">
                Black player
              </label>
              <input
                id="black-name"
                data-testid="input-black-name"
                maxLength={20}
                placeholder="Black"
                value={blackName}
                onChange={(e) => setBlackName(e.target.value)}
              />
            </section>
          </div>
        )}

        <section className="field">
          <span className="field-label">Time control (minutes + increment seconds)</span>
          <div className="chips">
            {PRESETS.map((p) => (
              <button
                key={formatTimeControl(p)}
                type="button"
                className={!isCustom && sameTc(p, tc) ? "chip chip-on" : "chip"}
                data-testid={`tc-${formatTimeControl(p)}`}
                onClick={() => {
                  setIsCustom(false);
                  setTc(p);
                }}
              >
                {formatTimeControl(p)}
              </button>
            ))}
            <button
              type="button"
              className={isCustom ? "chip chip-on" : "chip"}
              data-testid="tc-custom"
              onClick={() => {
                setIsCustom(true);
                applyCustom(customMinutes, customInc);
              }}
            >
              Custom
            </button>
          </div>
          {isCustom && (
            <div className="field-row custom-tc">
              <label>
                <span className="muted">Minutes</span>
                <input
                  type="number"
                  min={1}
                  max={180}
                  data-testid="custom-minutes"
                  value={customMinutes}
                  onChange={(e) => {
                    setCustomMinutes(e.target.value);
                    applyCustom(e.target.value, customInc);
                  }}
                />
              </label>
              <label>
                <span className="muted">Increment (s)</span>
                <input
                  type="number"
                  min={0}
                  max={180}
                  data-testid="custom-increment"
                  value={customInc}
                  onChange={(e) => {
                    setCustomInc(e.target.value);
                    applyCustom(customMinutes, e.target.value);
                  }}
                />
              </label>
            </div>
          )}
        </section>

        {timed && (
          <section className="field">
            <span className="field-label">Clock mode</span>
            <Segmented
              label="Clock mode"
              value={clockMode}
              onChange={setClockMode}
              options={[
                { value: "auto", label: "Automatic", testId: "clock-auto" },
                { value: "manual", label: "Manual (tap to switch)", testId: "clock-manual" },
              ]}
            />
            <p className="muted hint">
              {clockMode === "auto"
                ? "The clock switches by itself as soon as a move is made."
                : "Moves do not touch the clock. Tap a clock to start it and to pass the turn."}
            </p>
          </section>
        )}

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" data-testid="start-game">
            Start game
          </button>
        </div>
      </form>
    </div>
  );
}
