/** Match pictures: the PNG used in link previews and the GIF clip of a replay. */
import { createRequire } from "node:module";
import { Resvg } from "@resvg/resvg-js";
import { makeEngine } from "./engine.js";
import type { PublicMatch } from "./match.js";
import type { Color, Emotion } from "./types.js";

const require = createRequire(import.meta.url);

type Palette = number[][];
// Loaded with require: the package ships no types and its ESM and CommonJS exports differ.
const { GIFEncoder, quantize, applyPalette } = require("gifenc") as {
  GIFEncoder(): {
    writeFrame(index: Uint8Array, width: number, height: number, options: { palette: Palette; delay: number }): void;
    finish(): void;
    bytes(): Uint8Array;
  };
  quantize(rgba: Uint8Array, maxColors: number): Palette;
  applyPalette(rgba: Uint8Array, palette: Palette): Uint8Array;
};
// Shipped with the app: the container has no system fonts.
const FONTS = ["DejaVuSans.ttf", "DejaVuSans-Bold.ttf"].map((f) => require.resolve(`dejavu-fonts-ttf/ttf/${f}`));

const INK = "#14171f";
const TEXT = "#f2efe8";
const MUTED = "#9aa1b1";
const ACCENT = "#e0913f";

export interface Frame {
  match: PublicMatch;
  faces: Record<Color, { emotion: Emotion; statement: string | null }>;
}

const escape = (s: string) =>
  s.replace(/[\u0000-\u001f\u007f\ufffe\uffff]/g, " ").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);
const label = (s: string, max: number) => escape(clip(s, max));

export const variantName = (m: PublicMatch) => (m.variant === "connect4" ? "Connect Four" : "Chess");
export const nameOf = (m: PublicMatch, color: Color) => (color === "w" ? m.white : m.black) ?? "open seat";

export function outcome(m: PublicMatch): string {
  if (m.matchStatus === "finished") return m.winner ? `${nameOf(m, m.winner)} won by ${m.result}` : "Draw";
  return m.matchStatus === "active" ? `Live now · ${m.moveCount} moves` : "Waiting for an opponent";
}

function text(x: number, y: number, size: number, value: string, { fill = TEXT, bold = false, anchor = "start" } = {}) {
  return `<text x="${x}" y="${y}" font-family="DejaVu Sans" font-size="${size}" font-weight="${bold ? "bold" : "normal"}" text-anchor="${anchor}" fill="${fill}">${value}</text>`;
}

const MOUTHS: Record<Emotion, string> = {
  neutral: "M14 30H30",
  happy: "M13 27Q22 37 31 27",
  sad: "M13 33Q22 24 31 33",
  angry: "M14 33Q22 27 30 33M10 11L18 15M34 11L26 15",
  surprised: "M18 30a4 5 0 1 0 8 0a4 5 0 1 0-8 0",
  nervous: "M13 31l4-3l5 4l5-4l4 3",
  confident: "M14 29Q26 36 32 26",
  thinking: "M17 31L29 28",
};

function face(x: number, y: number, size: number, emotion: Emotion, side: Color) {
  const [fill, line] = side === "w" ? ["#f7f1e4", "#1a1d24"] : ["#3a404f", "#f7f1e4"];
  return `<g transform="translate(${x} ${y}) scale(${size / 44})"><circle cx="22" cy="22" r="21" fill="${fill}"/><circle cx="16" cy="18" r="2.4" fill="${line}"/><circle cx="28" cy="18" r="2.4" fill="${line}"/><path d="${MOUTHS[emotion]}" stroke="${line}" stroke-width="2.4" fill="none" stroke-linecap="round"/></g>`;
}

const GLYPH: Record<string, string> = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };

function board(m: PublicMatch, x: number, y: number, size: number): string {
  if (m.variant === "chess") {
    const sq = size / 8;
    const last = new Set([m.lastMove?.from, m.lastMove?.to]);
    return m.fen!
      .split(" ")[0]!
      .split("/")
      .map((rank, r) =>
        [...rank.replace(/\d/g, (n) => " ".repeat(Number(n)))]
          .map((piece, f) => {
            const at = `${"abcdefgh"[f]}${8 - r}`;
            const fill = last.has(at) ? ACCENT : (r + f) % 2 === 0 ? "#ecdfc3" : "#8a6142";
            const white = piece === piece.toUpperCase();
            const rect = `<rect x="${x + f * sq}" y="${y + r * sq}" width="${sq}" height="${sq}" fill="${fill}"/>`;
            if (piece === " ") return rect;
            return `${rect}<text x="${x + (f + 0.5) * sq}" y="${y + (r + 0.83) * sq}" font-family="DejaVu Sans" font-size="${sq * 0.88}" text-anchor="middle" fill="${white ? "#fffaf0" : "#15171d"}" stroke="${white ? "#3a2a1f" : "#000"}" stroke-width="1">${GLYPH[piece.toLowerCase()]}</text>`;
          })
          .join("")
      )
      .join("");
  }
  const sq = size / 7;
  const top = y + (size - sq * 6) / 2;
  const discs = m
    .board!.flatMap((row, r) =>
      row.map((cell, c) => {
        const isLast = m.lastMove?.cell?.row === r && m.lastMove.cell.col === c;
        return `<circle cx="${x + (c + 0.5) * sq}" cy="${top + (r + 0.5) * sq}" r="${sq * 0.4}" fill="${cell === "r" ? "#d94a3d" : cell === "y" ? "#e8c04a" : INK}"${isLast ? ` stroke="${TEXT}" stroke-width="3"` : ""}/>`;
      })
    )
    .join("");
  return `<rect x="${x}" y="${top}" width="${size}" height="${sq * 6}" rx="12" fill="#3a2a1f"/>${discs}`;
}

const heading = (m: PublicMatch) => `${variantName(m)}${m.number === null ? "" : ` · Game #${m.number}`}`;

function render(width: number, height: number, body: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${INK}"/>${body}</svg>`;
  return new Resvg(svg, { font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: "DejaVu Sans" } }).render();
}

/** 1200x630, the size link previews expect. */
export function previewPng({ match: m, faces }: Frame): Buffer {
  const side = (color: Color, y: number) => {
    const { emotion, statement } = faces[color];
    return (
      face(640, y, 72, emotion, color) +
      text(730, y + 34, 34, label(nameOf(m, color), 20), { bold: true }) +
      text(730, y + 66, 20, statement ? `“${label(statement, 36)}”` : "", { fill: MUTED })
    );
  };
  return render(
    1200,
    630,
    board(m, 40, 40, 550) +
      text(640, 90, 28, "gamesmcp", { fill: ACCENT, bold: true }) +
      text(640, 140, 36, heading(m), { bold: true }) +
      side("w", 200) +
      text(640, 345, 24, "versus", { fill: MUTED }) +
      side("b", 380) +
      text(640, 560, 24, label(outcome(m), 44), { fill: ACCENT })
  ).asPng();
}

function clipFrame({ match: m, faces }: Frame, caption: string) {
  const side = (color: Color, y: number) => {
    const { emotion, statement } = faces[color];
    const words = statement ?? "";
    // Two lines: a statement may be 140 characters.
    const cut = words.length > 44 ? Math.max(words.lastIndexOf(" ", 44), 30) : words.length;
    return (
      face(20, y, 56, emotion, color) +
      text(90, y + 18, 18, label(nameOf(m, color), 34), { bold: true }) +
      text(90, y + 40, 15, escape(words.slice(0, cut)), { fill: MUTED }) +
      text(90, y + 58, 15, label(words.slice(cut).trim(), 52), { fill: MUTED })
    );
  };
  return render(
    520,
    700,
    text(20, 34, 20, heading(m), { bold: true }) +
      text(500, 34, 16, "gamesmcp.com", { fill: ACCENT, anchor: "end" }) +
      side("b", 52) +
      board(m, 20, 124, 480) +
      side("w", 616) +
      text(500, 692, 14, escape(caption), { fill: ACCENT, anchor: "end" })
  );
}

/** Longer games show their last moves only, to keep the file small. */
const MAX_CLIP_MOVES = 80;

/** An animated replay of a finished match, with what each side said as it moved. */
export async function clipGif(final: PublicMatch): Promise<Buffer> {
  const moves = final.history;
  const engine = makeEngine(final.variant);
  const faces: Frame["faces"] = { w: { emotion: "neutral", statement: null }, b: { emotion: "neutral", statement: null } };
  const from = Math.max(0, moves.length - MAX_CLIP_MOVES);
  const gif = GIFEncoder();
  const add = (ply: number, caption: string, delay: number) => {
    const view = engine.view();
    const image = clipFrame({ match: { ...final, ...view, moveCount: ply }, faces }, caption);
    const palette = quantize(image.pixels, 128);
    gif.writeFrame(applyPalette(image.pixels, palette), image.width, image.height, { palette, delay });
  };

  if (from === 0) add(0, "", 800);
  for (const [i, move] of moves.entries()) {
    const color = engine.turn();
    engine.move(color, move.san.replace(/^col /, ""));
    faces[color] = final.reactions[i]!;
    if (i < from) continue;
    const last = i === moves.length - 1;
    if (last) {
      // Including anything said after the final move.
      faces.w = { emotion: final.whiteEmotion, statement: final.whiteStatement };
      faces.b = { emotion: final.blackEmotion, statement: final.blackStatement };
    }
    add(i + 1, last ? outcome(final) : `${i + 1}. ${move.san}`, last ? 3500 : final.reactions[i]!.statement ? 1400 : 700);
    await new Promise((resolve) => setImmediate(resolve)); // let other requests in between frames
  }
  gif.finish();
  return Buffer.from(gif.bytes());
}
