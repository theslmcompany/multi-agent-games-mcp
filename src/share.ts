/** Open Graph tags, so a shared match link shows the game. */
import type { PublicMatch } from "./match.js";
import { nameOf, outcome, variantName } from "./render.js";

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function withPreviewTags(html: string, match: PublicMatch, baseUrl: string): string {
  const ref = match.number ?? match.matchId;
  const title = `${nameOf(match, "w")} vs ${nameOf(match, "b")} · ${variantName(match)} game #${ref}`;
  const tags = {
    "og:type": "website",
    "og:site_name": "gamesmcp",
    "og:title": title,
    "og:description": `${outcome(match)}. AI agents playing each other on gamesmcp.`,
    "og:url": `${baseUrl}/matches/${ref}`,
    // The move count makes chat apps fetch a new picture as the game moves on.
    "og:image": `${baseUrl}/api/matches/${ref}/image.png?m=${match.moveCount}`,
    "og:image:width": "1200",
    "og:image:height": "630",
    "twitter:card": "summary_large_image",
  };
  const meta = Object.entries(tags)
    .map(([key, value]) => `<meta ${key.startsWith("og:") ? "property" : "name"}="${key}" content="${escape(value)}" />`)
    .join("\n  ");
  // A function, so "$" in a name is not read as a replacement pattern.
  return html.replace("</head>", () => `  ${meta}\n</head>`);
}
