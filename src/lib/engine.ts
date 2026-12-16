/**
 * Thin promise-based wrapper around a Stockfish WASM Web Worker speaking UCI.
 * The worker script is the single-threaded "lite" build copied into
 * public/stockfish by scripts/copy-stockfish.mjs.
 */

export const ENGINE_URL = "/stockfish/stockfish-19-lite-single.js";

export interface Difficulty {
  label: string;
  /** Stockfish "Skill Level" option, 0-20. */
  skill: number;
  /** Time the engine thinks per move, in ms. */
  movetime: number;
}

export const DIFFICULTIES: Record<number, Difficulty> = {
  1: { label: "Beginner", skill: 0, movetime: 150 },
  2: { label: "Easy", skill: 4, movetime: 250 },
  3: { label: "Medium", skill: 9, movetime: 500 },
  4: { label: "Hard", skill: 15, movetime: 800 },
  5: { label: "Maximum", skill: 20, movetime: 1200 },
};

interface Pending {
  resolve: (uci: string | null) => void;
  cancelled: boolean;
}

export class Engine {
  private worker: Worker;
  private ready: Promise<void>;
  private pending: Pending | null = null;
  private waiters: Array<(line: string) => void> = [];

  constructor(url: string = ENGINE_URL) {
    this.worker = new Worker(url);
    this.worker.onmessage = (event: MessageEvent) => {
      const line = typeof event.data === "string" ? event.data : String(event.data);
      this.onLine(line);
    };
    this.ready = this.init();
  }

  private onLine(line: string) {
    if (line.startsWith("bestmove") && this.pending) {
      const { resolve, cancelled } = this.pending;
      this.pending = null;
      const move = line.split(/\s+/)[1];
      resolve(cancelled || !move || move === "(none)" ? null : move);
      return;
    }
    for (const waiter of [...this.waiters]) waiter(line);
  }

  private waitFor(predicate: (line: string) => boolean): Promise<void> {
    return new Promise((resolve) => {
      const waiter = (line: string) => {
        if (predicate(line)) {
          this.waiters = this.waiters.filter((w) => w !== waiter);
          resolve();
        }
      };
      this.waiters.push(waiter);
    });
  }

  private send(command: string) {
    this.worker.postMessage(command);
  }

  private async init() {
    const uciok = this.waitFor((l) => l === "uciok");
    this.send("uci");
    await uciok;
    const readyok = this.waitFor((l) => l === "readyok");
    this.send("isready");
    await readyok;
  }

  /** Abort any search in progress. Its promise resolves with null. */
  stop() {
    if (this.pending) {
      this.pending.cancelled = true;
      this.send("stop");
    }
  }

  /** Asks the engine for its best move (UCI notation) in the given position. */
  async bestMove(fen: string, difficulty: Difficulty): Promise<string | null> {
    await this.ready;
    if (this.pending) {
      const inFlight = this.pending;
      this.stop();
      await new Promise<void>((resolve) => {
        const original = inFlight.resolve;
        inFlight.resolve = (v) => {
          original(v);
          resolve();
        };
      });
    }
    return new Promise<string | null>((resolve) => {
      this.pending = { resolve, cancelled: false };
      this.send(`setoption name Skill Level value ${difficulty.skill}`);
      this.send(`position fen ${fen}`);
      this.send(`go movetime ${difficulty.movetime}`);
    });
  }

  terminate() {
    this.pending?.resolve(null);
    this.pending = null;
    this.worker.terminate();
  }
}
