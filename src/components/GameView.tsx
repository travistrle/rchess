"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { DIFFICULTIES, Engine } from "@/lib/engine";
import { formatTimeControl, remainingAt } from "@/lib/clock";
import {
  DEFAULT_CONFIG,
  computerColor,
  createGame,
  gameReducer,
  outcomeText,
  type GameConfig,
} from "@/lib/game";
import {
  colorName,
  opposite,
  outcomeResultCode,
  parseUci,
  type Color,
  type PromotionPiece,
} from "@/lib/rules";
import { BoardPanel } from "./BoardPanel";
import { MoveList } from "./MoveList";
import { NewGameDialog } from "./NewGameDialog";
import { PlayerBar } from "./PlayerBar";

export function GameView() {
  const [state, dispatch] = useReducer(gameReducer, DEFAULT_CONFIG, (c) => createGame(c));
  const [dialogOpen, setDialogOpen] = useState(true);
  const [flipped, setFlipped] = useState(false);
  const [viewPly, setViewPly] = useState<number | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);
  const engineRef = useRef<Engine | null>(null);

  const { config, moves, fens, outcome, clock } = state;
  const comp = computerColor(config);
  const turn: Color = moves.length % 2 === 0 ? "w" : "b";
  const livePly = moves.length;
  const shownPly = viewPly ?? livePly;
  const viewingLive = shownPly === livePly;

  const baseOrientation: Color = config.mode === "single" ? config.playerColor : "w";
  const orientation: Color = flipped ? opposite(baseOrientation) : baseOrientation;

  const startGame = useCallback((next: GameConfig) => {
    dispatch({ type: "new", config: next });
    setFlipped(false);
    setViewPly(null);
    setDialogOpen(false);
  }, []);

  const restart = () => {
    dispatch({ type: "restart" });
    setFlipped(false);
    setViewPly(null);
  };

  const switchColor = () => {
    startGame({ ...config, playerColor: opposite(config.playerColor), names: { w: config.names.b, b: config.names.w } });
  };

  useEffect(() => () => {
    engineRef.current?.terminate();
    engineRef.current = null;
  }, []);

  // Computer's turn: ask Stockfish and play its reply.
  useEffect(() => {
    if (comp === null || outcome || turn !== comp) return;
    let cancelled = false;
    if (!engineRef.current) {
      try {
        engineRef.current = new Engine();
      } catch (err) {
        setEngineError(String(err));
        return;
      }
    }
    const engine = engineRef.current;
    const fen = fens[fens.length - 1];
    const started = Date.now();
    engine
      .bestMove(fen, DIFFICULTIES[config.difficulty] ?? DIFFICULTIES[3])
      .then((uci) => {
        if (cancelled || !uci) return;
        const move = parseUci(uci);
        if (!move) return;
        const wait = Math.max(0, 350 - (Date.now() - started));
        setTimeout(() => {
          if (!cancelled) dispatch({ type: "move", move, now: Date.now() });
        }, wait);
      })
      .catch((err) => !cancelled && setEngineError(String(err)));
    return () => {
      cancelled = true;
      engine.stop();
    };
  }, [comp, outcome, turn, fens, config.difficulty, state.gameId]);

  // Flag-fall detection: wake up exactly when the running clock hits zero.
  useEffect(() => {
    if (outcome || clock.running === null) return;
    const ms = remainingAt(clock, clock.running, Date.now());
    const id = setTimeout(() => dispatch({ type: "tick", now: Date.now() }), ms + 15);
    return () => clearTimeout(id);
  }, [clock, outcome]);

  // Keyboard navigation through the move list.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) return;
      if (dialogOpen) return;
      if (e.key === "ArrowLeft") setViewPly(Math.max(0, shownPly - 1));
      else if (e.key === "ArrowRight") {
        const next = Math.min(livePly, shownPly + 1);
        setViewPly(next === livePly ? null : next);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shownPly, livePly, dialogOpen]);

  const handleMove = (from: string, to: string, promotion?: PromotionPiece) => {
    if (!viewingLive) return;
    dispatch({ type: "move", move: { from, to, promotion }, now: Date.now() });
  };

  const movableColor: Color | null =
    outcome || !viewingLive || dialogOpen
      ? null
      : config.mode === "single"
        ? config.playerColor
        : turn;

  const shownMove = shownPly > 0 ? moves[shownPly - 1] : null;
  const names = config.names;
  const top = opposite(orientation);
  const bottom = orientation;
  const manual = config.clockMode === "manual" && !clock.unlimited;
  const tapClock = () => dispatch({ type: "tapClock", now: Date.now() });

  const fen = fens[shownPly];
  const text = outcome ? outcomeText(outcome, names) : null;
  const resultCode = outcome ? outcomeResultCode(outcome) : null;

  const inCheck = useMemo(() => {
    const last = moves[livePly - 1];
    return !!last && /[+#]$/.test(last.san);
  }, [moves, livePly]);

  const statusLine = outcome
    ? null
    : `${names[turn] === colorName(turn) ? colorName(turn) : `${names[turn]} (${colorName(turn)})`} to move${inCheck ? " - check!" : ""}`;

  const selfResignColor: Color = config.playerColor;

  const playerBar = (color: Color) => (
    <PlayerBar
      color={color}
      name={names[color]}
      isComputer={comp === color}
      clock={clock}
      active={turn === color}
      gameOver={!!outcome}
      tappable={manual}
      onTap={tapClock}
    />
  );

  return (
    <main className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo" aria-hidden>
            &#9822;
          </span>
          <span className="brand-name">RChess</span>
        </div>
        <span className="tagline">Free chess. No sign-up.</span>
      </header>

      <div className="layout">
        <section className="board-col" aria-label="Chess board">
          {playerBar(top)}
          <BoardPanel
            fen={fen}
            orientation={orientation}
            movableColor={movableColor}
            lastMove={shownMove ? { from: shownMove.from, to: shownMove.to } : null}
            onMove={handleMove}
          />
          {playerBar(bottom)}
        </section>

        <aside className="side" aria-label="Game panel">
          <div className="card info-card">
            <div className="info-meta" data-testid="game-meta">
              {config.mode === "single"
                ? `vs Stockfish (${DIFFICULTIES[config.difficulty]?.label})`
                : "Two players"}
              {" - "}
              {formatTimeControl(config.timeControl)}
              {!clock.unlimited && ` - ${config.clockMode === "auto" ? "auto" : "manual"} clock`}
            </div>
            {outcome && text ? (
              <div className="result" data-testid="result" role="status">
                <div className="result-headline">{text.headline}</div>
                <div className="muted">{text.detail}</div>
                <div className="result-actions">
                  <button className="btn btn-primary" onClick={() => setDialogOpen(true)}>
                    New game
                  </button>
                  <button className="btn" onClick={restart} data-testid="rematch">
                    Rematch
                  </button>
                </div>
              </div>
            ) : (
              <div className="status" data-testid="status">
                {statusLine}
                {comp === turn && <span className="thinking"> thinking...</span>}
              </div>
            )}
            {engineError && (
              <div className="error" role="alert">
                Could not start Stockfish: {engineError}
              </div>
            )}
          </div>

          <div className="card moves-card">
            <MoveList
              moves={moves}
              viewPly={shownPly}
              result={resultCode}
              onSelect={(ply) => setViewPly(ply === livePly ? null : ply)}
            />
            <div className="nav">
              <button className="icon-btn" aria-label="First move" onClick={() => setViewPly(0)} disabled={shownPly === 0}>
                &laquo;
              </button>
              <button className="icon-btn" aria-label="Previous move" onClick={() => setViewPly(Math.max(0, shownPly - 1))} disabled={shownPly === 0}>
                &lsaquo;
              </button>
              <button
                className="icon-btn"
                aria-label="Next move"
                onClick={() => {
                  const next = shownPly + 1;
                  setViewPly(next >= livePly ? null : next);
                }}
                disabled={viewingLive}
              >
                &rsaquo;
              </button>
              <button className="icon-btn" aria-label="Latest move" onClick={() => setViewPly(null)} disabled={viewingLive}>
                &raquo;
              </button>
            </div>
          </div>

          <div className="card actions">
            <button className="btn btn-primary" onClick={() => setDialogOpen(true)} data-testid="new-game">
              New game
            </button>
            <button className="btn" onClick={restart} data-testid="restart">
              Restart
            </button>
            <button className="btn" onClick={() => setFlipped((f) => !f)} data-testid="flip">
              Flip board
            </button>
            {config.mode === "single" ? (
              <>
                <button className="btn" onClick={switchColor} data-testid="switch-color">
                  Switch color
                </button>
                <button
                  className="btn btn-danger"
                  disabled={!!outcome}
                  onClick={() => dispatch({ type: "resign", color: selfResignColor, now: Date.now() })}
                  data-testid="resign"
                >
                  Resign
                </button>
              </>
            ) : (
              <>
                <button
                  className="btn btn-danger"
                  disabled={!!outcome}
                  onClick={() => dispatch({ type: "resign", color: "w", now: Date.now() })}
                  data-testid="resign-w"
                >
                  White resigns
                </button>
                <button
                  className="btn btn-danger"
                  disabled={!!outcome}
                  onClick={() => dispatch({ type: "resign", color: "b", now: Date.now() })}
                  data-testid="resign-b"
                >
                  Black resigns
                </button>
                <button
                  className="btn"
                  disabled={!!outcome}
                  onClick={() => dispatch({ type: "agreeDraw", now: Date.now() })}
                  data-testid="draw"
                >
                  Agree draw
                </button>
              </>
            )}
          </div>
        </aside>
      </div>

      {dialogOpen && (
        <NewGameDialog
          initial={config}
          onStart={startGame}
          onCancel={() => setDialogOpen(false)}
        />
      )}
    </main>
  );
}
