"use client";

import { useMemo, useState } from "react";
import { Chess } from "chess.js";
import { Chessboard, defaultPieces } from "react-chessboard";
import type { CSSProperties } from "react";
import {
  isPromotionMove,
  legalTargets,
  type Color,
  type PromotionPiece,
} from "@/lib/rules";

interface Props {
  fen: string;
  orientation: Color;
  /** The side allowed to move by hand right now, or null if the board is locked. */
  movableColor: Color | null;
  lastMove: { from: string; to: string } | null;
  onMove: (from: string, to: string, promotion?: PromotionPiece) => void;
}

const PROMOTION_PIECES: PromotionPiece[] = ["q", "r", "b", "n"];
const PROMOTION_NAMES: Record<PromotionPiece, string> = {
  q: "Queen",
  r: "Rook",
  b: "Bishop",
  n: "Knight",
};

export function BoardPanel({ fen, orientation, movableColor, lastMove, onMove }: Props) {
  const chess = useMemo(() => new Chess(fen), [fen]);
  const [selected, setSelected] = useState<string | null>(null);
  const [promotion, setPromotion] = useState<{ from: string; to: string } | null>(null);

  const turn = chess.turn();
  const canMove = movableColor !== null && movableColor === turn;
  // Selection/promotion belong to a position; drop them when it changes.
  const [seenFen, setSeenFen] = useState(fen);
  if (seenFen !== fen) {
    setSeenFen(fen);
    setSelected(null);
    setPromotion(null);
  }

  const attempt = (from: string, to: string): boolean => {
    if (!canMove) return false;
    if (!legalTargets(chess, from).includes(to)) return false;
    if (isPromotionMove(chess, from, to)) {
      setPromotion({ from, to });
      setSelected(null);
      return true;
    }
    setSelected(null);
    onMove(from, to);
    return true;
  };

  const targets = selected && canMove ? legalTargets(chess, selected) : [];

  const squareStyles: Record<string, CSSProperties> = {};
  if (lastMove) {
    squareStyles[lastMove.from] = { background: "rgba(155, 199, 0, 0.41)" };
    squareStyles[lastMove.to] = { background: "rgba(155, 199, 0, 0.56)" };
  }
  if (chess.inCheck()) {
    const king = chess
      .board()
      .flat()
      .find((sq) => sq && sq.type === "k" && sq.color === turn);
    if (king) {
      squareStyles[king.square] = {
        background:
          "radial-gradient(ellipse at center, rgba(255,0,0,1) 0%, rgba(231,0,0,1) 25%, rgba(169,0,0,0) 89%, rgba(158,0,0,0) 100%)",
      };
    }
  }
  if (selected && canMove) {
    squareStyles[selected] = { background: "rgba(20, 85, 30, 0.5)" };
  }
  for (const sq of targets) {
    const occupied = chess.get(sq as never);
    squareStyles[sq] = {
      ...squareStyles[sq],
      background: occupied
        ? "radial-gradient(transparent 0%, transparent 79%, rgba(20,85,0,0.35) 80%)"
        : "radial-gradient(rgba(20,85,30,0.5) 19%, transparent 20%)",
    };
  }

  return (
    <div className="board-wrap" data-testid="board">
      <Chessboard
        options={{
          id: "rchess-board",
          position: fen,
          boardOrientation: orientation === "w" ? "white" : "black",
          allowDragging: canMove,
          showAnimations: true,
          animationDurationInMs: 150,
          squareStyles,
          darkSquareStyle: { backgroundColor: "#b58863" },
          lightSquareStyle: { backgroundColor: "#f0d9b5" },
          boardStyle: { borderRadius: 6, boxShadow: "0 12px 40px rgba(0,0,0,0.45)" },
          canDragPiece: ({ piece }) => canMove && piece.pieceType[0] === turn,
          onPieceDrop: ({ sourceSquare, targetSquare }) => {
            if (!targetSquare) return false;
            return attempt(sourceSquare, targetSquare);
          },
          onSquareClick: ({ piece, square }) => {
            if (!canMove) return;
            if (selected && selected !== square && attempt(selected, square)) return;
            if (piece && piece.pieceType[0] === turn && square !== selected) {
              setSelected(square);
            } else {
              setSelected(null);
            }
          },
        }}
      />
      {promotion && (
        <div className="promo-overlay" role="dialog" aria-label="Choose promotion piece">
          <div className="promo-card">
            <p>Promote to</p>
            <div className="promo-choices">
              {PROMOTION_PIECES.map((p) => {
                const key = `${turn}${p.toUpperCase()}`;
                return (
                  <button
                    key={p}
                    type="button"
                    className="promo-btn"
                    title={PROMOTION_NAMES[p]}
                    aria-label={PROMOTION_NAMES[p]}
                    data-testid={`promote-${p}`}
                    onClick={() => {
                      const { from, to } = promotion;
                      setPromotion(null);
                      onMove(from, to, p);
                    }}
                  >
                    {defaultPieces[key]({ svgStyle: { width: "100%", height: "100%" } })}
                  </button>
                );
              })}
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => setPromotion(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
