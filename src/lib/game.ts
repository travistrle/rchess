import type { Color, MoveInput, Outcome } from "./rules";
import {
  opposite,
  positionOutcome,
  replay,
  timeoutOutcome,
  tryMove,
} from "./rules";
import {
  createClock,
  flaggedSide,
  startClock,
  stopClock,
  switchClock,
  tickClock,
  type ClockState,
  type TimeControl,
} from "./clock";

export type GameMode = "single" | "two";
export type ClockMode = "auto" | "manual";

export const COMPUTER_NAME = "Stockfish";

export interface GameConfig {
  mode: GameMode;
  /** The human's colour in single-player mode (also decides board orientation). */
  playerColor: Color;
  names: Record<Color, string>;
  timeControl: TimeControl;
  clockMode: ClockMode;
  /** Computer strength, 1 (easiest) to 5 (strongest). */
  difficulty: number;
}

export interface MoveRecord extends MoveInput {
  san: string;
  color: Color;
}

export interface GameState {
  config: GameConfig;
  /** Increments on every new game / restart so async work can detect staleness. */
  gameId: number;
  moves: MoveRecord[];
  /** FEN for every position: fens[0] is the start, fens[i] is after move i. */
  fens: string[];
  outcome: Outcome | null;
  clock: ClockState;
}

export const START_FEN =
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export const DEFAULT_CONFIG: GameConfig = {
  mode: "two",
  playerColor: "w",
  names: { w: "White", b: "Black" },
  timeControl: { minutes: 10, increment: 0 },
  clockMode: "auto",
  difficulty: 3,
};

export function computerColor(config: GameConfig): Color | null {
  return config.mode === "single" ? opposite(config.playerColor) : null;
}

/** Fills in blank names and fixes the computer's name for single-player games. */
export function normalizeConfig(config: GameConfig): GameConfig {
  const names = { ...config.names };
  const comp = computerColor(config);
  for (const color of ["w", "b"] as const) {
    if (color === comp) names[color] = COMPUTER_NAME;
    else names[color] = names[color].trim() || (color === "w" ? "White" : "Black");
  }
  if (config.mode === "single" && comp !== null) {
    const human = opposite(comp);
    if (names[human] === COMPUTER_NAME) names[human] = "You";
  }
  return { ...config, names };
}

export function createGame(config: GameConfig, gameId = 1): GameState {
  const normalized = normalizeConfig(config);
  return {
    config: normalized,
    gameId,
    moves: [],
    fens: [START_FEN],
    outcome: null,
    clock: createClock(normalized.timeControl),
  };
}

export type GameAction =
  | { type: "new"; config: GameConfig }
  | { type: "restart" }
  | { type: "move"; move: MoveInput; now: number }
  | { type: "tick"; now: number }
  | { type: "tapClock"; now: number }
  | { type: "resign"; color: Color; now: number }
  | { type: "agreeDraw"; now: number };

const turnOf = (state: GameState): Color => (state.moves.length % 2 === 0 ? "w" : "b");

function finish(state: GameState, outcome: Outcome, now: number): GameState {
  return { ...state, outcome, clock: stopClock(state.clock, now) };
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case "new":
      return createGame(action.config, state.gameId + 1);

    case "restart":
      return createGame(state.config, state.gameId + 1);

    case "move": {
      if (state.outcome) return state;
      const chess = replay(state.moves);
      const played = tryMove(chess, action.move);
      if (!played) return state;

      const record: MoveRecord = {
        from: played.from,
        to: played.to,
        promotion: played.promotion as MoveRecord["promotion"],
        san: played.san,
        color: played.color,
      };
      const next: GameState = {
        ...state,
        moves: [...state.moves, record],
        fens: [...state.fens, chess.fen()],
      };

      const outcome = positionOutcome(chess);
      if (outcome) return finish(next, outcome, action.now);

      if (state.config.clockMode === "auto" && !state.clock.unlimited) {
        const clock =
          state.clock.running === null
            ? startClock(state.clock, opposite(played.color), action.now)
            : switchClock(state.clock, action.now);
        return { ...next, clock };
      }
      return next;
    }

    case "tick": {
      if (state.outcome) return state;
      const ticked = tickClock(state.clock, action.now);
      const flagged = flaggedSide(ticked);
      if (flagged) {
        const outcome = timeoutOutcome(replay(state.moves), flagged);
        return finish({ ...state, clock: ticked }, outcome, action.now);
      }
      return state;
    }

    case "tapClock": {
      if (state.outcome || state.clock.unlimited) return state;
      const clock =
        state.clock.running === null
          ? startClock(state.clock, turnOf(state), action.now)
          : switchClock(state.clock, action.now);
      return { ...state, clock };
    }

    case "resign":
      if (state.outcome) return state;
      return finish(
        state,
        { kind: "resignation", winner: opposite(action.color) },
        action.now,
      );

    case "agreeDraw":
      if (state.outcome) return state;
      return finish(state, { kind: "agreement", winner: null }, action.now);
  }
}

export function outcomeText(
  outcome: Outcome,
  names: Record<Color, string>,
): { headline: string; detail: string } {
  const winnerName = outcome.winner ? names[outcome.winner] : null;
  const loser = outcome.winner ? opposite(outcome.winner) : null;
  const colorWord = (c: Color) => (c === "w" ? "White" : "Black");
  switch (outcome.kind) {
    case "checkmate":
      return {
        headline: `Checkmate - ${winnerName} wins`,
        detail: `${colorWord(loser!)} is checkmated.`,
      };
    case "timeout":
      return {
        headline: `${winnerName} wins on time`,
        detail: `${colorWord(loser!)} ran out of time.`,
      };
    case "resignation":
      return {
        headline: `${winnerName} wins by resignation`,
        detail: `${colorWord(loser!)} resigned.`,
      };
    case "stalemate":
      return { headline: "Draw - stalemate", detail: "The side to move has no legal move but is not in check." };
    case "repetition":
      return { headline: "Draw - threefold repetition", detail: "The same position occurred three times." };
    case "insufficient":
      return { headline: "Draw - insufficient material", detail: "Neither side can force checkmate." };
    case "fifty-move":
      return { headline: "Draw - fifty-move rule", detail: "Fifty moves without a capture or pawn move." };
    case "agreement":
      return { headline: "Draw - by agreement", detail: "Both players agreed to a draw." };
  }
}
