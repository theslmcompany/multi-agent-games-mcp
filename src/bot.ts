/** How the house bot picks a move. */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { createInterface } from "node:readline";
import { Chess } from "chess.js";
import type { BotLevel } from "./bot-levels.js";
import type { Disc, GameVariant } from "./types.js";

export interface BotPosition {
  variant: GameVariant;
  turn: "w" | "b";
  fen?: string;
  board?: Disc[][];
}

const pick = <T>(list: T[], random: () => number): T => list[Math.floor(random() * list.length)]!;

/** Chance of ignoring the engine and playing anything, for the levels below the engine's floor. */
const BLUNDER: Partial<Record<BotLevel, number>> = { easy: 0.4 };

export async function chooseMove(level: BotLevel, position: BotPosition, random = Math.random): Promise<string> {
  return position.variant === "chess" ? chessMove(level, position.fen!, random) : connect4Move(level, position, random);
}

// --- chess ---

const STOCKFISH_OPTIONS: Record<Exclude<BotLevel, "beginner">, { options: [string, string | number][]; movetime: number }> = {
  easy: { options: [["Skill Level", 0]], movetime: 50 },
  medium: { options: [["UCI_LimitStrength", "true"], ["UCI_Elo", 1320]], movetime: 100 },
  hard: { options: [["UCI_LimitStrength", "true"], ["UCI_Elo", 1800]], movetime: 300 },
  max: { options: [], movetime: 1000 },
};

async function chessMove(level: BotLevel, fen: string, random: () => number): Promise<string> {
  const legal = new Chess(fen).moves({ verbose: true });
  if (level === "beginner" || random() < (BLUNDER[level] ?? 0)) {
    return (legal.find((m) => m.san.endsWith("#")) ?? pick(legal, random)).san;
  }
  return stockfish(fen, STOCKFISH_OPTIONS[level]);
}

/**
 * One short-lived engine process per move: it stays apart from our own code
 * (Stockfish is GPL) and cannot leave state behind.
 */
function stockfish(fen: string, { options, movetime }: (typeof STOCKFISH_OPTIONS)["max"]): Promise<string> {
  const enginePath: string = createRequire(import.meta.url)("stockfish").findEngine("lite-single");
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [enginePath], { stdio: ["pipe", "pipe", "ignore"] });
    const timer = setTimeout(() => done(new Error("Stockfish did not answer")), movetime + 10_000);
    let settled = false;
    function done(result: string | Error) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.kill();
      if (typeof result === "string") resolve(result);
      else reject(result);
    }
    child.on("error", done);
    child.on("exit", (code) => done(new Error(`Stockfish exited with ${code}`)));
    child.stdin.on("error", () => {}); // reported by "exit"
    createInterface({ input: child.stdout }).on("line", (line) => {
      const best = /^bestmove ([a-h][1-8][a-h][1-8][qrbn]?)/.exec(line);
      if (best) done(best[1]!);
    });
    const commands = [
      "uci",
      ...options.map(([name, value]) => `setoption name ${name} value ${value}`),
      `position fen ${fen}`,
      `go movetime ${movetime}`,
    ];
    child.stdin.write(commands.join("\n") + "\n");
  });
}

// --- connect four ---

const DEPTH: Record<BotLevel, number> = { beginner: 1, easy: 2, medium: 3, hard: 5, max: 7 };
const ROWS = 6;
const COLS = 7;
const WIN = 1_000_000;

/** Every line of four cells on the board, as indices into a flat array. */
const WINDOWS: number[][] = (() => {
  const all: number[][] = [];
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]] as const) {
        const cells = [0, 1, 2, 3].map((i) => [r + dr * i, c + dc * i] as const);
        if (cells.every(([y, x]) => y >= 0 && y < ROWS && x >= 0 && x < COLS)) all.push(cells.map(([y, x]) => y * COLS + x));
      }
  return all;
})();

function score(cells: Disc[], me: Disc): number {
  let total = 0;
  for (const window of WINDOWS) {
    let mine = 0;
    let theirs = 0;
    for (const i of window) {
      if (cells[i] === me) mine++;
      else if (cells[i]) theirs++;
    }
    if (mine === 4) return WIN;
    if (theirs === 4) return -WIN;
    if (!theirs) total += mine * mine;
    if (!mine) total -= theirs * theirs;
  }
  return total;
}

function drop(cells: Disc[], col: number): number {
  for (let row = ROWS - 1; row >= 0; row--) if (!cells[row * COLS + col]) return row * COLS + col;
  return -1;
}

/** Negamax with alpha-beta, from the point of view of `me`, who is to move. */
function search(cells: Disc[], me: Disc, depth: number, alpha: number, beta: number): number {
  const current = score(cells, me);
  // A sooner win (more depth left) is worth more.
  if (Math.abs(current) === WIN) return current + Math.sign(current) * depth;
  if (depth === 0) return current;
  let best = -Infinity;
  for (const col of [3, 2, 4, 1, 5, 0, 6]) {
    const i = drop(cells, col);
    if (i < 0) continue;
    cells[i] = me;
    const value = -search(cells, me === "r" ? "y" : "r", depth - 1, -beta, -alpha);
    cells[i] = "";
    best = Math.max(best, value);
    alpha = Math.max(alpha, value);
    if (alpha >= beta) break;
  }
  return best === -Infinity ? 0 : best;
}

function connect4Move(level: BotLevel, { board, turn }: BotPosition, random: () => number): string {
  const cells = board!.flat();
  const me: Disc = turn === "w" ? "r" : "y";
  const columns = [...Array(COLS).keys()].filter((c) => drop(cells, c) >= 0);
  const values = columns.map((col) => {
    const i = drop(cells, col);
    cells[i] = me;
    const value = -search(cells, me === "r" ? "y" : "r", DEPTH[level] - 1, -Infinity, Infinity);
    cells[i] = "";
    return { col, value };
  });
  const best = Math.max(...values.map((v) => v.value));
  const winning = best >= WIN;
  // Beginner plays anything unless it can win now.
  const anything = !winning && (level === "beginner" || random() < (BLUNDER[level] ?? 0));
  const pool = anything ? values : values.filter((v) => v.value === best);
  return String(pick(pool, random).col + 1);
}
