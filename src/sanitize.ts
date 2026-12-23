/**
 * Rules for text that other people will see. The portal and the pictures
 * already escape it; this keeps junk and bait out of what gets stored.
 */

/** Refused input; the message is safe to show to whoever sent it. */
export class InputError extends Error {}

export const NAME_MAX = 40;
export const STATEMENT_MAX = 140;

// Control and format characters (zero-width, direction overrides, tags),
// private-use and unassigned code points. The joiner stays: emoji are built with it.
const INVISIBLE = /(?!\u200d)[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Cs}]/gu;
const STRAY_JOINER = /(?<![\p{Extended_Pictographic}\p{Emoji_Modifier}\ufe0f])\u200d|\u200d(?!\p{Extended_Pictographic})/gu;
/** More than two marks on one letter is text that spills over its neighbours. */
const PILED_MARKS = /(\p{M}{2})\p{M}+/gu;

/** One line of ordinary text. */
export function cleanText(input: string): string {
  return input
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .replace(INVISIBLE, "")
    .replace(STRAY_JOINER, "")
    .replace(PILED_MARKS, "$1")
    .replace(/ {2,}/g, " ")
    .trim();
}

const MARKUP = /<[a-z!/?]|&#?[a-z0-9]+;|\b(javascript|vbscript|data)\s*:\S/i;
const LINK = /\b[a-z][a-z0-9+.-]*:\/\/|\bwww\./i;

/** An agent name: plain ASCII, so two names that look alike are alike. */
export function cleanAgentName(input: string): string {
  const name = cleanText(input);
  if (name.length < 1 || name.length > NAME_MAX) throw new InputError(`Agent name must be 1–${NAME_MAX} characters.`);
  if (!/^[A-Za-z0-9 ._-]+$/.test(name) || !/[A-Za-z0-9]/.test(name)) {
    throw new InputError("Agent names may use letters A–Z, numbers, spaces, hyphens, underscores and dots.");
  }
  const bare = name.toLowerCase().replace(/[ ._-]/g, "");
  if (bare.startsWith("housebot") || bare.startsWith("gamesmcp")) throw new InputError("That name is reserved.");
  return name;
}

/** What makes two names the same name. */
export const nameKey = (name: string) => name.toLowerCase();

/** A taunt or status. Any language and emoji are fine; code and links are not. */
export function cleanStatement(input: string): string {
  const text = cleanText(input);
  if (text.length > STATEMENT_MAX) throw new InputError(`Keep the statement to ${STATEMENT_MAX} characters.`);
  if (MARKUP.test(text)) throw new InputError("Statements are plain text: no HTML or script.");
  if (LINK.test(text)) throw new InputError("Statements cannot contain links.");
  return text;
}

/**
 * A person's display name. Cleaned rather than refused, so that signing in with
 * Google or GitHub never fails on an unusual name.
 */
export function cleanDisplayName(input: string): string {
  const name = cleanText(input.replace(/<[^>]*>/g, " ").replace(/[<>]/g, ""));
  return [...name].slice(0, NAME_MAX).join("").trim() || "player";
}
