"use client";

import { useEffect, useRef } from "react";
import type { MoveRecord } from "@/lib/game";

interface Props {
  moves: MoveRecord[];
  /** Number of moves applied in the position on the board (0 = start). */
  viewPly: number;
  result: string | null;
  onSelect: (ply: number) => void;
}

export function MoveList({ moves, viewPly, result, onSelect }: Props) {
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const active = activeRef.current;
    if (!container) return;
    if (active) {
      const top = active.offsetTop - container.clientHeight / 2;
      container.scrollTo({ top: Math.max(0, top) });
    } else {
      container.scrollTo({ top: 0 });
    }
  }, [viewPly, moves.length]);

  const rows: Array<{ number: number; white?: MoveRecord; black?: MoveRecord }> = [];
  for (let i = 0; i < moves.length; i += 2) {
    rows.push({ number: i / 2 + 1, white: moves[i], black: moves[i + 1] });
  }

  const cell = (move: MoveRecord | undefined, ply: number) => {
    if (!move) return <span className="move-cell move-empty" />;
    const active = viewPly === ply;
    return (
      <button
        type="button"
        ref={active ? activeRef : undefined}
        className={`move-cell move-btn ${active ? "move-active" : ""}`}
        onClick={() => onSelect(ply)}
        data-testid={`move-${ply}`}
      >
        {move.san}
      </button>
    );
  };

  return (
    <div className="movelist" ref={containerRef} data-testid="move-list">
      {rows.length === 0 && <p className="muted movelist-empty">No moves yet. White to play.</p>}
      {rows.map((row, i) => (
        <div className="move-row" key={row.number}>
          <span className="move-num">{row.number}.</span>
          {cell(row.white, i * 2 + 1)}
          {cell(row.black, i * 2 + 2)}
        </div>
      ))}
      {result && (
        <div className="move-result" data-testid="move-result">
          {result}
        </div>
      )}
    </div>
  );
}
