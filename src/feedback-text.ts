/** What may be stored from a feedback submission. Kept free of the database so it can be tested alone. */
import { InputError, cleanText } from "./sanitize.js";

export const FEEDBACK_MAX = 2000;

/** Like cleanText, but paragraphs survive. Links are fine: only admins read this, as plain text. */
export function cleanFeedback(input: string): string {
  const message = input
    .split(/\r\n|\r|\n/)
    .map(cleanText)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!message) throw new InputError("Write something first.");
  if (message.length > FEEDBACK_MAX) throw new InputError(`Keep feedback to ${FEEDBACK_MAX} characters.`);
  return message;
}

/** The path a sender was on, without anything that works as a key: invite codes, reset tokens. */
export function cleanPage(input: string): string {
  const path = cleanText(input.split(/[?#]/)[0] ?? "");
  if (!path.startsWith("/")) return "/";
  return path.replace(/^\/invite\/.+/i, "/invite/…").slice(0, 200);
}
