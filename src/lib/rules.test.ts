import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import {
  isPromotionMove,
  legalTargets,
  parseUci,
  positionOutcome,
  replay,
  timeoutOutcome,
  tryMove,
  type MoveInput,
} from "./rules";

const uci = (list: string): MoveInput[] =>
  list.split(" ").map((m) => parseUci(m) as MoveInput);

describe("legal move enforcement", () => {
  it("accepts a legal move and rejects an illegal one without mutating", () => {
    const chess = new Chess();
    expect(tryMove(chess, { from: "e2", to: "e4" })?.san).toBe("e4");
    const fen = chess.fen();
    expect(tryMove(chess, { from: "e7", to: "e3" })).toBeNull();
    expect(tryMove(chess, { from: "e2", to: "e4" })).toBeNull(); // wrong side / empty
    expect(tryMove(chess, { from: "a9", to: "a1" })).toBeNull(); // garbage
    expect(chess.fen()).toBe(fen);
  });

  it("does not allow moving the opponent's pieces or leaving the king in check", () => {
    const chess = replay(uci("e2e4 e7e5 d1h5 b8c6"));
    expect(tryMove(chess, { from: "a7", to: "a6" })).toBeNull(); // black piece on white's turn
    const pinned = new Chess("4k3/4r3/8/8/8/8/4B3/4K3 w - - 0 1");
    expect(legalTargets(pinned, "e2").length).toBe(0); // bishop is pinned
    expect(tryMove(pinned, { from: "e2", to: "d3" })).toBeNull();
  });

  it("lists legal targets for a square", () => {
    const chess = new Chess();
    expect(legalTargets(chess, "e2").sort()).toEqual(["e3", "e4"]);
    expect(legalTargets(chess, "g1").sort()).toEqual(["f3", "h3"]);
    expect(legalTargets(chess, "e1")).toEqual([]);
  });
});

describe("special moves", () => {
  it("handles castling and rejects it through check", () => {
    const chess = new Chess("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
    expect(tryMove(chess, { from: "e1", to: "g1" })?.san).toBe("O-O");
    expect(chess.get("f1")).toMatchObject({ type: "r", color: "w" });
    expect(tryMove(chess, { from: "e8", to: "c8" })?.san).toBe("O-O-O");

    const attacked = new Chess("r3k2r/8/8/8/8/5r2/8/R3K2R w KQkq - 0 1");
    expect(tryMove(attacked, { from: "e1", to: "g1" })).toBeNull();
    expect(tryMove(attacked, { from: "e1", to: "c1" })?.san).toBe("O-O-O");
  });

  it("handles en passant, only immediately after the double push", () => {
    const chess = replay(uci("e2e4 a7a6 e4e5 d7d5"));
    const ep = tryMove(chess, { from: "e5", to: "d6" });
    expect(ep?.san).toBe("exd6");
    expect(ep?.flags).toContain("e");
    expect(chess.get("d5")).toBeFalsy();

    const late = replay(uci("e2e4 a7a6 e4e5 d7d5 b1c3 a6a5"));
    expect(tryMove(late, { from: "e5", to: "d6" })).toBeNull();
  });

  it("requires a promotion piece and promotes correctly", () => {
    const chess = new Chess("8/P6k/8/8/8/8/8/K7 w - - 0 1");
    expect(isPromotionMove(chess, "a7", "a8")).toBe(true);
    expect(isPromotionMove(chess, "a1", "a2")).toBe(false);
    expect(tryMove(chess, { from: "a7", to: "a8" })).toBeNull();
    const move = tryMove(chess, { from: "a7", to: "a8", promotion: "n" });
    expect(move?.san).toBe("a8=N");
    expect(chess.get("a8")).toMatchObject({ type: "n", color: "w" });
  });

  it("parses UCI strings", () => {
    expect(parseUci("e2e4")).toEqual({ from: "e2", to: "e4", promotion: undefined });
    expect(parseUci("e7e8q")).toEqual({ from: "e7", to: "e8", promotion: "q" });
    expect(parseUci("(none)")).toBeNull();
  });
});

describe("game outcome detection", () => {
  it("detects checkmate (fool's mate) and names the winner", () => {
    const chess = replay(uci("f2f3 e7e5 g2g4 d8h4"));
    expect(positionOutcome(chess)).toEqual({ kind: "checkmate", winner: "b" });
    expect(chess.history().at(-1)).toBe("Qh4#");
  });

  it("detects stalemate", () => {
    const chess = new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1");
    expect(positionOutcome(chess)).toEqual({ kind: "stalemate", winner: null });
  });

  it("detects insufficient material", () => {
    expect(positionOutcome(new Chess("8/8/4k3/8/8/3K4/8/8 w - - 0 1"))?.kind).toBe("insufficient");
    expect(positionOutcome(new Chess("8/8/4k3/8/8/3KN3/8/8 w - - 0 1"))?.kind).toBe("insufficient");
    expect(positionOutcome(new Chess("8/8/4k3/8/8/3KR3/8/8 w - - 0 1"))).toBeNull();
  });

  it("detects threefold repetition", () => {
    const chess = replay(uci("g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8"));
    expect(positionOutcome(chess)).toEqual({ kind: "repetition", winner: null });
  });

  it("detects the fifty-move rule", () => {
    const chess = new Chess("8/8/4k3/8/8/3K4/8/R7 w - - 99 80");
    expect(positionOutcome(chess)).toBeNull();
    tryMove(chess, { from: "a1", to: "a2" });
    expect(positionOutcome(chess)).toEqual({ kind: "fifty-move", winner: null });
  });

  it("returns null for an ongoing game", () => {
    expect(positionOutcome(new Chess())).toBeNull();
  });
});

describe("timeout outcome", () => {
  it("awards the win to the opponent", () => {
    const chess = new Chess();
    expect(timeoutOutcome(chess, "w")).toEqual({ kind: "timeout", winner: "b" });
    expect(timeoutOutcome(chess, "b")).toEqual({ kind: "timeout", winner: "w" });
  });

  it("is a draw when the opponent cannot possibly mate", () => {
    const bareKing = new Chess("4k3/8/8/8/8/8/4P3/4K3 w - - 0 1");
    expect(timeoutOutcome(bareKing, "w")).toEqual({ kind: "insufficient", winner: null });
    expect(timeoutOutcome(bareKing, "b")).toEqual({ kind: "timeout", winner: "w" });
  });
});
