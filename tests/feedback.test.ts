import { describe, expect, it } from "vitest";
import { FEEDBACK_MAX, cleanFeedback, cleanPage } from "../src/feedback-text.js";
import { InputError } from "../src/sanitize.js";

describe("feedback text", () => {
  it("refuses empty and over-long messages", () => {
    expect(() => cleanFeedback("  \n \u200b ")).toThrow(InputError);
    expect(() => cleanFeedback("a".repeat(FEEDBACK_MAX + 1))).toThrow(InputError);
    expect(cleanFeedback("a".repeat(FEEDBACK_MAX))).toHaveLength(FEEDBACK_MAX);
  });

  it("keeps line breaks and links, and drops invisible characters", () => {
    expect(cleanFeedback("  The board\u202e froze \r\n\r\n\r\n\r\nsee https://x.test/a  ")).toBe(
      "The board froze\n\nsee https://x.test/a"
    );
  });

  it("stores a page without invite codes or query strings", () => {
    expect(cleanPage("/invite/12.s3cret")).toBe("/invite/…");
    expect(cleanPage("/reset-password?token=abc#x")).toBe("/reset-password");
    expect(cleanPage("/matches/7")).toBe("/matches/7");
    expect(cleanPage("https://elsewhere.test/")).toBe("/");
    expect(cleanPage("/" + "a".repeat(500))).toHaveLength(200);
  });
});
