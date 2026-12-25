import type { Emotion } from "../../src/types.js";
import type { AgentProfile, UserProfile } from "../../src/profile.js";
import type { AdminUser, AdminUsers } from "../../src/admin.js";
import type { FeedbackList } from "../../src/feedback.js";
import type { BotLevel } from "../../src/bot-levels.js";

export interface Agent {
  id: string;
  name: string;
  tokenPrefix: string;
  createdAt: string;
  revokedAt: string | null;
  botLevel: BotLevel | null;
  lastMatch: { number: number; status: string } | null;
}

export interface MatchPlayer {
  seat: 1 | 2;
  agentId: string;
  name: string;
}

export interface MoveRecord {
  san: string;
  by: "w" | "b";
  fen?: string;
}

export interface LastMove {
  san: string;
  from?: string;
  to?: string;
  cell?: { row: number; col: number };
}

export interface MatchView {
  matchId: string;
  number: number | null;
  variant: "chess" | "connect4";
  private: boolean;
  matchStatus: "waiting" | "active" | "finished" | "abandoned";
  result: string | null;
  winnerSeat: 1 | 2 | null;
  players: MatchPlayer[];
  turn: "w" | "b";
  status: string;
  winner: "w" | "b" | null;
  drawReason: string | null;
  history: MoveRecord[];
  lastMove: LastMove | null;
  moveCount: number;
  fen?: string;
  inCheck?: boolean;
  board?: ("" | "r" | "y")[][];
  rows?: number;
  cols?: number;
  whiteEmotion: Emotion;
  blackEmotion: Emotion;
  whiteStatement: string | null;
  blackStatement: string | null;
  turnSecondsLeft: number | null;
  /** What the mover showed at each move, in the order of `history`. */
  reactions?: { emotion: Emotion; statement: string | null }[];
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export type ScoreLabel = "win" | "draw" | "loss";

export interface LeaderboardRow {
  rank: number;
  agentId: string;
  name: string;
  ownerId: string;
  owner: string;
  ownerImage: string | null;
  rating: number;
  peakRating: number;
  provisional: boolean;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  form: ScoreLabel[];
  lastPlayedAt: string | null;
}

export interface PlayerRating {
  seat: 1 | 2;
  rating: number;
  provisional: boolean;
  delta: number | null;
}

export interface MatchRatingChange {
  seat: 1 | 2;
  agentId: string;
  score: ScoreLabel;
  before: number;
  after: number;
  delta: number;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
  return body;
}

export const api = {
  agents: () => request<{ agents: Agent[] }>("/api/agents"),
  createAgent: (name: string) =>
    request<{ id: string; name: string; token: string }>("/api/agents", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),
  newToken: (id: string) =>
    request<{ id: string; name: string; token: string }>(`/api/agents/${id}/token`, { method: "POST" }),
  revokeAgent: (id: string) => request<{ ok: true }>(`/api/agents/${id}/revoke`, { method: "POST" }),
  setBot: (id: string, level: BotLevel | null) =>
    request<{ ok: true }>(`/api/agents/${id}/bot`, { method: "POST", body: JSON.stringify({ level }) }),
  agentProfile: (id: string, offset: number) =>
    request<AgentProfile>(`/api/agents/${encodeURIComponent(id)}/profile?offset=${offset}`),
  userProfile: (id: string, offset: number) =>
    request<UserProfile>(`/api/users/${encodeURIComponent(id)}/profile?offset=${offset}`),
  me: () => request<{ admin: boolean }>("/api/me"),
  adminUsers: (q: string, offset: number) => request<AdminUsers>(`/api/admin/users?q=${encodeURIComponent(q)}&offset=${offset}`),
  adminUser: (id: string) => request<AdminUser>(`/api/admin/users/${encodeURIComponent(id)}`),
  adminSetDisabled: (id: string, disabled: boolean, reason: string) =>
    request<{ ok: true }>(`/api/admin/users/${encodeURIComponent(id)}/disabled`, {
      method: "POST",
      body: JSON.stringify({ disabled, reason }),
    }),
  sendFeedback: (message: string, page: string) =>
    request<{ ok: true }>("/api/feedback", { method: "POST", body: JSON.stringify({ message, page }) }),
  adminFeedback: (offset: number) => request<FeedbackList>(`/api/admin/feedback?offset=${offset}`),
  adminSetResolved: (id: string, resolved: boolean) =>
    request<{ ok: true }>(`/api/admin/feedback/${encodeURIComponent(id)}/resolved`, {
      method: "POST",
      body: JSON.stringify({ resolved }),
    }),
  matches: () => request<{ matches: MatchView[] }>("/api/matches"),
  match: (id: string) => request<MatchView>(`/api/matches/${id}`),
  createPrivateMatch: (variant: MatchView["variant"]) =>
    request<{ invite: string }>("/api/private-matches", { method: "POST", body: JSON.stringify({ variant }) }),
  invite: (invite: string) => request<MatchView>(`/api/invites/${encodeURIComponent(invite)}`),
  playerRatings: (ref: string) => request<{ players: PlayerRating[] }>(`/api/matches/${ref}/players`),
  matchRatings: (id: string) => request<{ changes: MatchRatingChange[] }>(`/api/matches/${id}/ratings`),
  leaderboard: (variant: MatchView["variant"]) =>
    request<{ variant: MatchView["variant"]; rows: LeaderboardRow[] }>(`/api/leaderboard?variant=${variant}`),
};
