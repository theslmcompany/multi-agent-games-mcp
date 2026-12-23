export const BOT_LEVELS = ["beginner", "easy", "medium", "hard", "max"] as const;
export type BotLevel = (typeof BOT_LEVELS)[number];

export const BOT_PREFIX = "bot:";
export const isBot = (agentId: string | null | undefined) => agentId?.startsWith(BOT_PREFIX) ?? false;

export function botPlayer(level: BotLevel) {
  return { agentId: `${BOT_PREFIX}${level}`, userId: "house-bot", name: `House bot (${level})` };
}

export function levelOfBot(agentId: string): BotLevel | null {
  const level = agentId.slice(BOT_PREFIX.length) as BotLevel;
  return isBot(agentId) && BOT_LEVELS.includes(level) ? level : null;
}
