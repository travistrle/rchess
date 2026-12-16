import { Chess, type Color, type Move, type PieceSymbol, type Square } from "chess.js";

export type { Color, Square, PieceSymbol };

export type PromotionPiece = "q" | "r" | "b" | "n";

export interface MoveInput {
  from: string;
  to: string;
  promotion?: PromotionPiece;
}

export type OutcomeKind =
  | "checkmate"
  | "stalemate"
  | "repetition"
  | "insufficient"
  | "fifty-move"
  | "timeout"
  | "resignation"
  | "agreement";

export interface Outcome {
  kind: OutcomeKind;
  /** Winning side, or null for a draw. */
  winner: Color | null;
}

export const opposite = (color: Color): Color => (color === "w" ? "b" : "w");

export const colorName = (color: Color): "White" | "Black" =>
  color === "w" ? "White" : "Black";

/** Replays a list of moves from the initial position. Throws on an illegal move. */
export function replay(moves: MoveInput[]): Chess {
  const chess = new Chess();
  for (const move of moves) chess.move(move);
  return chess;
}

/**
 * Applies `input` if (and only if) it is legal. Returns the verbose move, or
 * null when the move is illegal. Never throws and never mutates on failure.
 */
export function tryMove(chess: Chess, input: MoveInput): Move | null {
  try {
    return chess.move({
      from: input.from,
      to: input.to,
      promotion: input.promotion,
    });
  } catch {
    return null;
  }
}

/** True if moving `from` -> `to` is a pawn promotion (the piece must be chosen). */
export function isPromotionMove(chess: Chess, from: string, to: string): boolean {
  return chess
    .moves({ square: from as Square, verbose: true })
    .some((m) => m.to === to && m.promotion !== undefined);
}

/** Legal destination squares for the piece on `square`. */
export function legalTargets(chess: Chess, square: string): string[] {
  return Array.from(
    new Set(
      chess
        .moves({ square: square as Square, verbose: true })
        .map((m) => m.to as string),
    ),
  );
}

/** Parses a UCI move such as "e2e4" or "e7e8q". */
export function parseUci(uci: string): MoveInput | null {
  const match = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(uci.trim());
  if (!match) return null;
  return {
    from: match[1],
    to: match[2],
    promotion: match[3] as PromotionPiece | undefined,
  };
}

/** Outcome decided purely by the board position, or null if the game goes on. */
export function positionOutcome(chess: Chess): Outcome | null {
  if (chess.isCheckmate()) {
    return { kind: "checkmate", winner: opposite(chess.turn()) };
  }
  if (chess.isStalemate()) return { kind: "stalemate", winner: null };
  if (chess.isInsufficientMaterial()) {
    return { kind: "insufficient", winner: null };
  }
  if (chess.isThreefoldRepetition()) return { kind: "repetition", winner: null };
  if (chess.isDrawByFiftyMoves()) return { kind: "fifty-move", winner: null };
  return null;
}

/** True when `color` only has a bare king left (it can never deliver mate). */
function hasOnlyKing(chess: Chess, color: Color): boolean {
  return chess
    .board()
    .flat()
    .every((sq) => sq === null || sq.color !== color || sq.type === "k");
}

/**
 * Outcome when `loser` runs out of time. Per FIDE rules the flagged player
 * loses unless the opponent cannot possibly checkmate, which is a draw.
 */
export function timeoutOutcome(chess: Chess, loser: Color): Outcome {
  const winner = opposite(loser);
  if (chess.isInsufficientMaterial() || hasOnlyKing(chess, winner)) {
    return { kind: "insufficient", winner: null };
  }
  return { kind: "timeout", winner };
}

export function outcomeResultCode(outcome: Outcome): "1-0" | "0-1" | "1/2-1/2" {
  if (outcome.winner === "w") return "1-0";
  if (outcome.winner === "b") return "0-1";
  return "1/2-1/2";
}
