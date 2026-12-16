# RChess

A clean, lichess-style chess web app. Play a friend on the same device or challenge
the Stockfish engine - no account, no sign-up, no backend.

**Milestone 1 features**

- Board on the left, SAN move list on the right (click a move or use the arrow keys to review the game).
- New game and restart; player names for both sides.
- 1 player (vs Stockfish, 5 strength levels, pick White / Black / Random, board orientation follows) or 2 players (local hot-seat).
- Only legal moves: illegal moves snap back. Promotion (piece picker), castling and en passant supported. Move by dragging or click-click.
- Results: checkmate (with winner), stalemate, draw by threefold repetition / insufficient material / fifty-move rule, timeout, resignation, and draw by agreement (2-player).
- Chess clock with presets (1+0 ... 30+0, unlimited) and custom minutes + increment.
  - **Automatic** (default): the clock starts after the first move and switches as soon as a move is made.
  - **Manual**: moves never touch the clock; tap a clock to start it and to pass the turn.

## Stack

TypeScript, Next.js (App Router, React 19), [chess.js](https://github.com/jhlywa/chess.js) for rules,
[react-chessboard](https://github.com/Clariity/react-chessboard) for the board, and
[Stockfish 19 (lite, single-threaded WASM)](https://github.com/nmrugg/stockfish.js) running in a Web Worker.

## Run it

Requires Node.js 20+.

```bash
npm install        # also copies the Stockfish WASM build into public/stockfish
npm run dev        # http://localhost:3000
```

Production build:

```bash
npm run build
npm start
```

Tests and type-check:

```bash
npm test           # vitest: rules, outcomes, clock and game-state reducer
npm run typecheck
```

## Project layout

```
src/lib/rules.ts     chess.js helpers: legal-move checks, promotion, outcomes, timeout rules
src/lib/clock.ts     pure chess-clock logic (increment, flag detection, formatting)
src/lib/game.ts      game state reducer (moves, clock modes, resign, draw, restart)
src/lib/engine.ts    promise wrapper around the Stockfish UCI web worker
src/components/      React UI (board, move list, player bars with clocks, new-game dialog)
scripts/copy-stockfish.mjs   copies the engine from node_modules into public/ (runs on install/dev/build)
```

## Notes

- The single-threaded Stockfish build is used on purpose: it needs no `SharedArrayBuffer`
  or special COOP/COEP headers, so it works on any static host. The lite network is ~2 MB and is
  only downloaded when the computer is asked to move.
- A flagged player loses on time unless the opponent has only a bare king / insufficient
  material, in which case the game is drawn (FIDE rule).
- Stockfish is licensed under GPL-3.0; it is served unmodified from `node_modules` as a separate worker script.
