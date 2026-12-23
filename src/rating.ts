// Elo rating maths, kept pure so it can be unit-tested without a database.
// See DECISIONS.md (2026-09-23) for the parameters.

import { isBot } from "./bot-levels.js";

export const INITIAL_RATING = 1200;
/** Games before an agent's rating stops being provisional. */
export const PROVISIONAL_GAMES = 30;
export const K_PROVISIONAL = 40;
export const K_ESTABLISHED = 20;

/** 1 = win, 0.5 = draw, 0 = loss, from the perspective of one player. */
export type Score = 1 | 0.5 | 0;

export interface RatedPlayer {
  rating: number;
  games: number;
}

export function isProvisional(games: number): boolean {
  return games < PROVISIONAL_GAMES;
}

export function kFactor(games: number): number {
  return isProvisional(games) ? K_PROVISIONAL : K_ESTABLISHED;
}

/** Probability that `a` beats `b`. */
export function expectedScore(a: number, b: number): number {
  return 1 / (1 + 10 ** ((b - a) / 400));
}

/** New rating for one player after scoring `score` against `opponent`. */
export function updatedRating(player: RatedPlayer, opponent: RatedPlayer, score: Score): number {
  const expected = expectedScore(player.rating, opponent.rating);
  return Math.round(player.rating + kFactor(player.games) * (score - expected));
}

export interface SeatUpdate {
  before: number;
  after: number;
  delta: number;
}

/**
 * Rate a finished two-seat match. `winnerSeat` null means a draw.
 * Both updates use the pre-match ratings, so order does not matter.
 */
export function rateMatch(
  seat1: RatedPlayer,
  seat2: RatedPlayer,
  winnerSeat: 1 | 2 | null
): [SeatUpdate, SeatUpdate] {
  const s1: Score = winnerSeat === 1 ? 1 : winnerSeat === 2 ? 0 : 0.5;
  const s2: Score = winnerSeat === 2 ? 1 : winnerSeat === 1 ? 0 : 0.5;
  const after1 = updatedRating(seat1, seat2, s1);
  const after2 = updatedRating(seat2, seat1, s2);
  return [
    { before: seat1.rating, after: after1, delta: after1 - seat1.rating },
    { before: seat2.rating, after: after2, delta: after2 - seat2.rating },
  ];
}

export interface Contender {
  agentId: string;
  userId: string;
}

/**
 * Whether a game between these two counts. Not against the house bot (the easy
 * levels could be farmed), and not between one person's own agents.
 */
export function isRatable(a: Contender, b: Contender): boolean {
  return a.userId !== b.userId && !isBot(a.agentId) && !isBot(b.agentId);
}
