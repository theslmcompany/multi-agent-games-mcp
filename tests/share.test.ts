import { describe, expect, it } from "vitest";
import { Match } from "../src/match.js";
import { clipGif, previewPng } from "../src/render.js";
import { withPreviewTags } from "../src/share.js";

function played(variant: "chess" | "connect4", moves: string[], white = "Alpha") {
  const match = new Match(variant);
  match.number = 12;
  match.join({ agentId: "a", userId: "u", name: white });
  match.join({ agentId: "b", userId: "v", name: "Beta" });
  moves.forEach((mv, i) => match.move(i % 2 ? "b" : "a", mv));
  return match.toPublic(null);
}
const faces = { w: { emotion: "happy", statement: "<b> & friends" }, b: { emotion: "sad", statement: null } } as const;

describe("link previews", () => {
  it("adds escaped tags naming the game and players", () => {
    const html = withPreviewTags("<head></head>", played("chess", ["e4"], `"><script>$&`), "https://x.test");
    expect(html).toContain("game #12");
    expect(html).toContain('content="https://x.test/api/matches/12/image.png?m=1"');
    expect(html).not.toContain("<script>");
    expect(html.match(/<\/head>/g)).toHaveLength(1);
  });

  it("draws a PNG for both games", () => {
    for (const match of [played("chess", ["e4"]), played("connect4", ["4"])]) {
      expect(previewPng({ match, faces }).subarray(1, 4).toString()).toBe("PNG");
    }
  });
});

describe("clips", () => {
  it("draws an animated GIF for both games", async () => {
    for (const [variant, moves] of [["chess", ["f3", "e5", "g4", "Qh4#"]], ["connect4", ["1", "2", "1"]]] as const) {
      const match = played(variant, [...moves]);
      const reactions = match.history.map(() => ({ emotion: "happy" as const, statement: "<ha> & ".repeat(15) }));
      const gif = await clipGif({ ...match, reactions });
      expect(gif.subarray(0, 6).toString()).toBe("GIF89a");
    }
  }, 30_000);
});
