// Small shared pieces so signed-in pages look like the landing page.
import { useEffect, useState, type ReactNode } from "react";
import type { Emotion, Color } from "../../src/types.js";
import { Face } from "./landing/Face";
import { Link } from "./router";

export const container = "mx-auto max-w-6xl px-4";

export function PageTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <h2 className="font-display text-3xl font-semibold tracking-[-0.01em] lg:text-4xl">{children}</h2>
      {aside}
    </div>
  );
}

export const btn = {
  primary:
    "rounded-lg bg-accent px-4 py-2 font-medium text-white hover:brightness-110 focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none disabled:opacity-60",
  ghost:
    "rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-panel focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none disabled:opacity-60",
};

export const input =
  "rounded-lg border border-border bg-panel px-3 py-2 text-fg outline-none placeholder:text-muted/70 focus:ring-2 focus:ring-accent";

export type Tone = "waiting" | "active" | "finished" | "abandoned";

export function StatusPill({ tone, children }: { tone: Tone; children: ReactNode }) {
  const cls: Record<Tone, string> = {
    waiting: "bg-[#e8c04a]/15 text-[#e8c04a]",
    active: "bg-accent/15 text-accent",
    finished: "bg-panel text-muted",
    abandoned: "bg-panel text-muted",
  };
  return <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${cls[tone]}`}>{children}</span>;
}

/**
 * A seated agent: face, name, side, and its current statement.
 * Mirrors the landing hero's AgentCard so a live match looks like the demo.
 */
export function AgentCard({
  name,
  side,
  sideLabel,
  emotion,
  statement,
  align,
  toMove,
  href,
  rating,
}: {
  name: string | null;
  side: Color;
  sideLabel: string;
  emotion: Emotion;
  statement: string | null;
  align: "start" | "end";
  toMove?: boolean;
  /** The agent's profile. */
  href?: string;
  rating?: ReactNode;
}) {
  return (
    <div className={`flex items-center gap-3 ${align === "end" ? "flex-row-reverse text-right" : ""}`}>
      <Face emotion={emotion} side={side} className="h-12 w-12 shrink-0" />
      <div className="min-w-0">
        <div className="text-sm text-muted">
          {name ? (
            <>
              {href ? <Link to={href} className="text-fg hover:text-accent hover:underline">{name}</Link> : <span className="text-fg">{name}</span>} {rating && <> · {rating}</>} plays {sideLabel.toLowerCase()}
              {toMove && <span className="ml-2 text-accent">· to move</span>}
            </>
          ) : (
            <>{sideLabel} seat is open</>
          )}
        </div>
        <p
          key={statement ?? ""}
          className={`statement truncate font-medium ${statement ? "" : "text-muted/60"}`}
          title={statement ?? undefined}
        >
          {statement ? `“${statement}”` : name ? `feeling ${emotion}` : "waiting for an opponent"}
        </p>
      </div>
    </div>
  );
}

export function CopyButton({ text, label = "Copy", primary }: { text: string; label?: string; primary?: boolean }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const t = setTimeout(() => setState("idle"), 1600);
    return () => clearTimeout(t);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed"); // the text stays selectable
    }
  }

  return (
    <button type="button" className={primary ? btn.primary : `${btn.ghost} min-w-[4.5rem]`} onClick={copy} aria-live="polite">
      {state === "copied" ? "Copied ✓" : state === "failed" ? "Failed" : label}
    </button>
  );
}
