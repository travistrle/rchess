import { describe, expect, it } from "vitest";
import {
  DEFAULT_CONFIG,
  COMPUTER_NAME,
  computerColor,
  createGame,
  gameReducer,
  normalizeConfig,
  outcomeText,
  type GameAction,
  type GameConfig,
  type GameState,
} from "./game";
import { parseUci } from "./rules";

const config = (over: Partial<GameConfig> = {}): GameConfig => ({
  ...DEFAULT_CONFIG,
  timeControl: { minutes: 1, increment: 0 },
  ...over,
});

function play(state: GameState, moves: string, startNow = 0, step = 1000): GameState {
  let now = startNow;
  for (const m of moves.split(" ")) {
    now += step;
    state = gameReducer(state, { type: "move", move: parseUci(m)!, now });
  }
  return state;
}

const act = (s: GameState, a: GameAction) => gameReducer(s, a);

describe("game reducer: moves", () => {
  it("records SAN, positions, and rejects illegal moves", () => {
    let s = createGame(config());
    s = play(s, "e2e4 e7e5 g1f3");
    expect(s.moves.map((m) => m.san)).toEqual(["e4", "e5", "Nf3"]);
    expect(s.fens).toHaveLength(4);
    const before = s;
    s = act(s, { type: "move", move: { from: "e7", to: "e4" }, now: 5000 });
    expect(s).toBe(before);
    s = act(s, { type: "move", move: { from: "a2", to: "a4" }, now: 5000 }); // wrong turn
    expect(s).toBe(before);
  });

  it("ends the game on checkmate and ignores further moves", () => {
    let s = play(createGame(config()), "f2f3 e7e5 g2g4 d8h4");
    expect(s.outcome).toEqual({ kind: "checkmate", winner: "b" });
    expect(s.clock.running).toBeNull();
    const after = act(s, { type: "move", move: { from: "a2", to: "a3" }, now: 9000 });
    expect(after).toBe(s);
    expect(outcomeText(s.outcome!, { w: "Ann", b: "Bob" }).headline).toBe("Checkmate - Bob wins");
  });

  it("detects draws by repetition and stalemate through play", () => {
    const s = play(createGame(config()), "g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8");
    expect(s.outcome?.kind).toBe("repetition");
  });
});

describe("game reducer: clock, auto mode", () => {
  it("is idle until white moves, then switches on every move", () => {
    let s = createGame(config({ timeControl: { minutes: 1, increment: 1 } }));
    expect(s.clock.running).toBeNull();
    s = act(s, { type: "move", move: { from: "e2", to: "e4" }, now: 1000 });
    expect(s.clock.running).toBe("b");
    s = act(s, { type: "move", move: { from: "e7", to: "e5" }, now: 4000 });
    expect(s.clock.running).toBe("w");
    expect(s.clock.remaining.b).toBe(60_000 - 3000 + 1000);
  });

  it("flags the running side as a timeout loss", () => {
    let s = createGame(config());
    s = act(s, { type: "move", move: { from: "e2", to: "e4" }, now: 0 });
    s = act(s, { type: "tick", now: 30_000 });
    expect(s.outcome).toBeNull();
    s = act(s, { type: "tick", now: 61_000 });
    expect(s.outcome).toEqual({ kind: "timeout", winner: "w" });
    expect(s.clock.running).toBeNull();
    expect(outcomeText(s.outcome!, { w: "Ann", b: "Bob" }).headline).toBe("Ann wins on time");
  });

  it("keeps moves in charge of the clock even after a tap", () => {
    let s = createGame(config());
    s = act(s, { type: "tapClock", now: 100 });
    s = act(s, { type: "move", move: { from: "e2", to: "e4" }, now: 500 });
    expect(s.clock.running).toBe("b");
  });
});

describe("game reducer: clock, manual mode", () => {
  it("does not switch on moves, only when the clock is tapped", () => {
    let s = createGame(config({ clockMode: "manual" }));
    s = act(s, { type: "move", move: { from: "e2", to: "e4" }, now: 1000 });
    expect(s.clock.running).toBeNull();
    s = act(s, { type: "tapClock", now: 2000 });
    expect(s.clock.running).toBe("b"); // black is to move
    s = act(s, { type: "move", move: { from: "e7", to: "e5" }, now: 5000 });
    expect(s.clock.running).toBe("b"); // still black's clock until tapped
    s = act(s, { type: "tapClock", now: 6000 });
    expect(s.clock.running).toBe("w");
    expect(s.clock.remaining.b).toBe(60_000 - 4000);
  });

  it("starts the clock for white at the beginning of the game", () => {
    let s = createGame(config({ clockMode: "manual" }));
    s = act(s, { type: "tapClock", now: 0 });
    expect(s.clock.running).toBe("w");
  });

  it("still detects timeouts", () => {
    let s = createGame(config({ clockMode: "manual" }));
    s = act(s, { type: "tapClock", now: 0 });
    s = act(s, { type: "tick", now: 70_000 });
    expect(s.outcome).toEqual({ kind: "timeout", winner: "b" });
  });
});

describe("game reducer: untimed, resign, draw, restart", () => {
  it("never runs a clock for untimed games", () => {
    let s = createGame(config({ timeControl: { minutes: 0, increment: 0 } }));
    s = act(s, { type: "move", move: { from: "e2", to: "e4" }, now: 0 });
    expect(s.clock.running).toBeNull();
    s = act(s, { type: "tick", now: 10 ** 9 });
    expect(s.outcome).toBeNull();
  });

  it("handles resignation by either side", () => {
    let s = act(createGame(config()), { type: "resign", color: "w", now: 10 });
    expect(s.outcome).toEqual({ kind: "resignation", winner: "b" });
    expect(outcomeText(s.outcome!, { w: "Ann", b: "Bob" }).headline).toBe("Bob wins by resignation");
    s = act(createGame(config()), { type: "resign", color: "b", now: 10 });
    expect(s.outcome).toEqual({ kind: "resignation", winner: "w" });
  });

  it("handles draw by agreement and does not overwrite a finished result", () => {
    let s = act(createGame(config()), { type: "agreeDraw", now: 1 });
    expect(s.outcome).toEqual({ kind: "agreement", winner: null });
    const again = act(s, { type: "resign", color: "w", now: 2 });
    expect(again).toBe(s);
  });

  it("restart keeps the config but resets the game; new applies a new config", () => {
    let s = play(createGame(config({ names: { w: "Ann", b: "Bob" } })), "e2e4 e7e5");
    const restarted = act(s, { type: "restart" });
    expect(restarted.moves).toEqual([]);
    expect(restarted.outcome).toBeNull();
    expect(restarted.config.names).toEqual({ w: "Ann", b: "Bob" });
    expect(restarted.gameId).toBe(s.gameId + 1);
    expect(restarted.clock.running).toBeNull();
    s = act(restarted, { type: "new", config: config({ mode: "single", playerColor: "b" }) });
    expect(s.config.mode).toBe("single");
    expect(s.gameId).toBe(restarted.gameId + 1);
  });
});

describe("config", () => {
  it("names the computer and fills blank names", () => {
    const c = normalizeConfig(
      config({ mode: "single", playerColor: "b", names: { w: "", b: "  " } }),
    );
    expect(computerColor(c)).toBe("w");
    expect(c.names).toEqual({ w: COMPUTER_NAME, b: "Black" });
    const two = normalizeConfig(config({ names: { w: " Ann ", b: "" } }));
    expect(two.names).toEqual({ w: "Ann", b: "Black" });
    expect(computerColor(two)).toBeNull();
  });
});
