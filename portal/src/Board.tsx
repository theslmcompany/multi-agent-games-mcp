import { Component, Suspense, lazy, useState, type ReactNode } from "react";
import { btn } from "./ui";
import type { MatchView } from "./api";

// Three.js loads only when a chess board is shown and motion is welcome.
const LiveScene = lazy(() => import("./LiveScene"));

/** Keeps the flat board if WebGL is missing or the chunk fails to load. */
class Fallback extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

// Same glyph-and-fill approach as the landing page's StaticBoard: every piece
// uses the filled glyph, coloured ivory or ink, on ivory/walnut squares.
const GLYPH: Record<string, string> = {
  K: "♚", Q: "♛", R: "♜", B: "♝", N: "♞", P: "♟",
  k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟",
};
const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];

function fenToGrid(fen: string): string[][] {
  return fen.split(" ")[0].split("/").map((row) => {
    const cells: string[] = [];
    for (const ch of row) {
      if (/\d/.test(ch)) for (let i = 0; i < Number(ch); i++) cells.push("");
      else cells.push(ch);
    }
    return cells;
  });
}

/** Board for a live or finished match. Highlights the last move; never animates on its own. */
const VIEW_KEY = "board-view";

/** The viewer's last choice; with none, 2D for people who prefer less motion. */
function initialView(): "2d" | "3d" {
  const saved = localStorage.getItem(VIEW_KEY);
  if (saved === "2d" || saved === "3d") return saved;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "2d" : "3d";
}

export function Board({ match }: { match: MatchView }) {
  const [view, setView] = useState(initialView);
  if (match.variant !== "chess" || !match.fen) return <FlatBoard match={match} />;
  const other = view === "3d" ? "2d" : "3d";
  const flat = <FlatBoard match={match} />;
  return (
    <div>
      <div className="mb-2 flex justify-end">
        <button
          type="button"
          className={btn.ghost}
          onClick={() => {
            localStorage.setItem(VIEW_KEY, other);
            setView(other);
          }}
        >
          Switch to {other.toUpperCase()}
        </button>
      </div>
      {view === "2d" ? (
        flat
      ) : (
        <Fallback fallback={flat}>
          <Suspense fallback={flat}>
            <div className="aspect-[5/4] w-full overflow-hidden rounded-2xl bg-gradient-to-b from-[#232a38] to-panel">
              <LiveScene match={match} />
            </div>
          </Suspense>
        </Fallback>
      )}
    </div>
  );
}

function FlatBoard({ match }: { match: MatchView }) {
  if (match.variant === "chess" && match.fen) {
    const grid = fenToGrid(match.fen);
    const last = match.lastMove;
    const hl = new Set([last?.from, last?.to].filter(Boolean));
    return (
      <div className="mx-auto w-full max-w-[560px] rounded-2xl bg-panel p-3 sm:p-4" style={{ filter: "drop-shadow(0 18px 24px rgba(0,0,0,.45))" }}>
        <div
          className="grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-lg ring-4 ring-[#3a2a1f]"
          role="img"
          aria-label={`Chess board after ${match.moveCount} moves`}
        >
          {grid.flatMap((row, r) =>
            row.map((piece, f) => {
              const light = (r + f) % 2 === 0;
              const square = `${FILES[f]}${8 - r}`;
              const white = piece !== "" && piece === piece.toUpperCase();
              return (
                <div
                  key={square}
                  className={`relative flex min-h-0 items-center justify-center overflow-hidden ${light ? "bg-ivory" : "bg-walnut"}`}
                >
                  {hl.has(square) && <span className="absolute inset-0 bg-accent/45" aria-hidden="true" />}
                  {piece && (
                    <span
                      className="relative text-[clamp(1.4rem,5.2vw,2.6rem)] leading-none"
                      style={{
                        color: white ? "#f7f1e4" : "#1a1d24",
                        WebkitTextStroke: white ? "1.1px #4a3626" : "0.5px #000",
                        textShadow: white ? "0 1px 2px rgba(0,0,0,.45)" : "0 1px 1px rgba(255,255,255,.12)",
                      }}
                    >
                      {GLYPH[piece]}
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }
  if (match.variant === "connect4" && match.board) {
    const cols = match.cols ?? 7;
    const lastCell = match.lastMove?.cell;
    return (
      <div className="mx-auto w-full max-w-[560px] rounded-2xl bg-panel p-3 sm:p-4" style={{ filter: "drop-shadow(0 18px 24px rgba(0,0,0,.45))" }}>
        <div
          className="grid gap-1.5 rounded-lg bg-walnut p-2 ring-4 ring-[#3a2a1f] sm:gap-2 sm:p-3"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          role="img"
          aria-label={`Connect Four board after ${match.moveCount} moves`}
        >
          {match.board.flatMap((row, r) =>
            row.map((cell, c) => {
              const isLast = lastCell?.row === r && lastCell?.col === c;
              return (
                <div
                  key={`${r}-${c}`}
                  className={`aspect-square rounded-full ${
                    cell === "r" ? "bg-[#d94a3d]" : cell === "y" ? "bg-[#e8c04a]" : "bg-surface/80"
                  } ${isLast ? "ring-2 ring-accent" : ""}`}
                />
              );
            })
          )}
        </div>
      </div>
    );
  }
  return <p className="text-muted">No board.</p>;
}
