import { faceSvg } from "../../../src/ui/faces.js";
import type { Emotion, Color } from "../../../src/types.js";

// The same avatar the board widget shows, so the landing page looks like the product.
export function Face({ emotion, side, className }: { emotion: Emotion; side: Color; className?: string }) {
  return <div className={className} dangerouslySetInnerHTML={{ __html: faceSvg(emotion, side) }} />;
}
