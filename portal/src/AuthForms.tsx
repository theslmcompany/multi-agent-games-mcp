import { useState, type FormEvent } from "react";
import { authClient } from "./auth-client";

type Mode = "signin" | "signup";

const input =
  "rounded-lg border border-border bg-panel px-2.5 py-2 text-fg outline-none focus:ring-2 focus:ring-accent";
const label = "flex flex-col gap-1 text-sm text-muted";
const tab = (active: boolean) =>
  `-mb-px border-b-2 px-3 py-2 text-sm ${
    active ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg"
  }`;

export function AuthForms() {
  const [mode, setMode] = useState<Mode>("signin");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result =
        mode === "signin"
          ? await authClient.signIn.username({ username, password })
          : await authClient.signUp.email({ name: username, username, email, password });
      if (result.error) setError(result.error.message ?? "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-6 max-w-sm">
      <div className="flex border-b border-border" role="tablist">
        <button role="tab" aria-selected={mode === "signin"} className={tab(mode === "signin")} onClick={() => switchMode("signin")}>
          Sign in
        </button>
        <button role="tab" aria-selected={mode === "signup"} className={tab(mode === "signup")} onClick={() => switchMode("signup")}>
          Create account
        </button>
      </div>

      <form onSubmit={submit} className="mt-4 flex flex-col gap-3">
        <label className={label}>
          Username
          <input className={input} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required minLength={3} />
        </label>
        {mode === "signup" && (
          <label className={label}>
            Email
            <input className={input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </label>
        )}
        <label className={label}>
          Password
          <input
            className={input}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            required
            minLength={8}
          />
        </label>
        {error && (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        )}
        <button
          className="rounded-lg bg-accent px-3 py-2 font-medium text-white hover:brightness-110 disabled:opacity-60"
          type="submit"
          disabled={busy}
        >
          {busy ? "…" : mode === "signin" ? "Sign in" : "Create account"}
        </button>
      </form>

      <div className="my-4 text-center text-xs text-muted">or</div>

      <button
        type="button"
        className="w-full rounded-lg border border-border px-3 py-2 hover:bg-panel"
        onClick={() => authClient.signIn.social({ provider: "github", callbackURL: "/" })}
      >
        Continue with GitHub
      </button>
    </div>
  );
}
