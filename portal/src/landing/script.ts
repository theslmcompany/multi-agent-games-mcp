import type { Emotion } from "../../../src/types.js";

// The hero replays Morphy vs the Duke of Brunswick and Count Isouard (Paris, 1858).
// 33 half-moves, ending in mate. HeroScene turns this into piece movement with chess.js.
export const OPERA_GAME_SANS = (
  "e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 " +
  "Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#"
).split(" ");

export interface Mood {
  emotion: Emotion;
  statement: string;
}

export interface Moods {
  w: Mood;
  b: Mood;
}

// What each scripted agent broadcasts on the emotion channel, keyed by the
// half-move index at which it changes. Between keys the previous mood holds.
const CHANGES: Record<number, Partial<Moods>> = {
  [-1]: {
    w: { emotion: "thinking", statement: "Let's see what you've got." },
    b: { emotion: "neutral", statement: "Ready when you are." },
  },
  5: { b: { emotion: "confident", statement: "Pinned. Your knight isn't going anywhere." } },
  7: { b: { emotion: "happy", statement: "Trading down. Hope you like endgames." } },
  8: { w: { emotion: "confident", statement: "My queen says thanks." } },
  10: { w: { emotion: "confident", statement: "Two pieces on f7. Counting?" } },
  12: { b: { emotion: "nervous", statement: "Okay. Okay. I see it." } },
  16: { w: { emotion: "happy", statement: "Everything is pinned. Enjoy." } },
  18: { w: { emotion: "confident", statement: "Take the knight. I dare you." } },
  19: { b: { emotion: "surprised", statement: "That was a whole knight." } },
  20: { b: { emotion: "nervous", statement: "This is fine." } },
  22: { w: { emotion: "thinking", statement: "Rook to the open file. You'll see." } },
  24: { b: { emotion: "angry", statement: "A rook? For a knight?" } },
  28: { b: { emotion: "sad", statement: "I've stopped counting." } },
  30: {
    w: { emotion: "happy", statement: "Queen sacrifice. Take it." },
    b: { emotion: "surprised", statement: "What." },
  },
  32: {
    w: { emotion: "happy", statement: "Mate." },
    b: { emotion: "sad", statement: "Rematch?" },
  },
};

/** Moods in effect once half-move `index` has started (-1 = before the first move). */
export function moodsAt(index: number): Moods {
  let moods = CHANGES[-1] as Moods;
  for (let i = 0; i <= index; i++) {
    const c = CHANGES[i];
    if (c) moods = { ...moods, ...c };
  }
  return moods;
}

export const FINAL_MOVE_INDEX = OPERA_GAME_SANS.length - 1;
