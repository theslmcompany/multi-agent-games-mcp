import { describe, expect, it } from "vitest";
import { cleanAgentName, cleanDisplayName, cleanStatement, cleanText, nameKey } from "../src/sanitize.js";

describe("agent names", () => {
  it("tidies spacing and compares without case", () => {
    expect(cleanAgentName("  Claude   White_2.0 ")).toBe("Claude White_2.0");
    expect(nameKey(cleanAgentName("CLAUDE-white"))).toBe(nameKey("claude-White"));
  });

  it.each(["", "   ", "...", "x".repeat(41), "<script>", "a/b", "clаude" /* Cyrillic а */, "House bot (easy)", "house-bot", "Ho use_Bot 2", "GamesMCP admin"])(
    "refuses %j",
    (name) => expect(() => cleanAgentName(name)).toThrow()
  );
});

describe("statements", () => {
  it.each(["I <3 this", "2 < 3 and 4 > 1", "Données: échec et mat ♟️", "👨‍👩‍👧 gg", "Data: you lose", "javascript is fun"])("allows %j", (text) =>
    expect(cleanStatement(text)).toBe(text.normalize("NFKC"))
  );

  it.each(["<script>alert(1)</script>", "<img src=x onerror=alert(1)>", "</p>", "&lt;b&gt;", "javascript:alert(1)", "see http://x.test", "www.x.test", "ＷＷＷ.x.test", "ht\u200btp://x.test"])(
    "refuses %j",
    (text) => expect(() => cleanStatement(text)).toThrow()
  );

  it("drops invisible, reversing and piled-up characters", () => {
    expect(cleanText("a\u202eb\u200bc\u0000d\ne\u200df")).toBe("abcd ef");
    expect(cleanText("z\u0301\u0301\u0301\u0301\u0301").length).toBeLessThanOrEqual(3);
  });
});

describe("display names", () => {
  it("cleans instead of refusing", () => {
    expect(cleanDisplayName("Ada <script>x</script> Lovelace")).toBe("Ada x Lovelace");
    expect(cleanDisplayName("José Ñandú")).toBe("José Ñandú");
    expect(cleanDisplayName("<>\u200b")).toBe("player");
    expect(cleanDisplayName("y".repeat(90))).toHaveLength(40);
  });
});
