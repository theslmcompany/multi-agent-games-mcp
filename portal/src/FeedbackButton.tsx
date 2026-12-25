import { useEffect, useState, type FormEvent } from "react";
import { FEEDBACK_MAX } from "../../src/feedback-text.js";
import { api } from "./api";
import { btn, input } from "./ui";

/** Floating on every page; the server works out who is signed in. */
export function FeedbackButton() {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function toggle() {
    // A half-written message is kept; the thanks note is not.
    if (state === "sent") setState("idle");
    setError(null);
    setOpen(!open);
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    setState("sending");
    setError(null);
    try {
      await api.sendFeedback(message, window.location.pathname);
      setMessage("");
      setState("sent");
    } catch (err) {
      setError((err as Error).message);
      setState("idle");
    }
  }

  return (
    <div className="fixed right-4 bottom-4 z-50 flex flex-col items-end gap-2">
      {open && (
        <div
          id="feedback-panel"
          role="dialog"
          aria-label="Send feedback"
          className="w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-border bg-surface p-4 shadow-xl shadow-black/50"
        >
          {state === "sent" ? (
            <p role="status">Thanks, we’ve got it.</p>
          ) : (
            <form onSubmit={send} className="flex flex-col gap-3">
              <label htmlFor="feedback-message" className="font-medium">
                Send feedback
              </label>
              <textarea
                id="feedback-message"
                className={`${input} min-h-28 w-full resize-y text-sm`}
                placeholder="What’s broken, confusing or missing?"
                maxLength={FEEDBACK_MAX}
                required
                autoFocus
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
              {error && <p role="alert" className="text-sm text-danger">{error}</p>}
              <button className={btn.primary} disabled={state === "sending" || !message.trim()}>
                {state === "sending" ? "Sending…" : "Send"}
              </button>
            </form>
          )}
        </div>
      )}
      <button
        type="button"
        className={`${btn.ghost} bg-panel shadow-lg shadow-black/40`}
        aria-expanded={open}
        aria-controls="feedback-panel"
        onClick={toggle}
      >
        {open ? "Close" : "Feedback"}
      </button>
    </div>
  );
}
