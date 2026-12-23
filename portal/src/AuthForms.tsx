import { useEffect, useState, type FormEvent } from "react";
import { authClient } from "./auth-client";
import { btn, input } from "./ui";

type Mode = "signin" | "signup" | "forgot";
type Providers = { google: boolean; github: boolean };

const label = "flex flex-col gap-1 text-sm text-muted";
const social =
  "flex w-full items-center justify-center gap-3 rounded-lg px-4 py-3 font-medium focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none";
const tab = (active: boolean) =>
  `-mb-px border-b-2 px-3 py-2 text-sm ${
    active ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg"
  }`;

function GoogleMark() {
  return (
    <svg viewBox="0 0 18 18" className="h-5 w-5" aria-hidden="true">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.96 10.71a5.41 5.41 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58z" />
    </svg>
  );
}

type Config = { providers: Providers; passwordReset: boolean };

function useConfig(): Config {
  const [config, setConfig] = useState<Config>({ providers: { google: false, github: false }, passwordReset: false });
  useEffect(() => {
    fetch("/api/config")
      .then((r) => r.json())
      .then((c: Config) => setConfig(c))
      .catch(() => {}); // email sign-in still works
  }, []);
  return config;
}

/** A failed social sign-in comes back here as ?error=code. */
function initialError(): string | null {
  const code = new URLSearchParams(window.location.search).get("error");
  return code ? `Sign-in failed (${code.replace(/_/g, " ")}). Try another way.` : null;
}

export function AuthForms() {
  const { providers, passwordReset } = useConfig();
  const [notice, setNotice] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(initialError);
  const [busy, setBusy] = useState(false);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setNotice(null);
  }

  const continueWith = (provider: keyof Providers) =>
    authClient.signIn.social({ provider, callbackURL: "/agents", errorCallbackURL: "/signin" });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      // callbackURL: where the verification link lands.
      const result =
        mode === "forgot"
          ? await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" })
          : mode === "signin"
            ? await authClient.signIn.email({ email, password, callbackURL: "/signin" })
            : await authClient.signUp.email({ name, email, password, callbackURL: "/signin" });
      if (result.error) {
        setError(
          result.error.code === "EMAIL_NOT_VERIFIED"
            ? "Verify your email first. We have sent you a new link."
            : (result.error.message ?? "Something went wrong.")
        );
      } else if (mode === "forgot") {
        setNotice("If that address has an account, a reset link is on its way.");
      } else if (mode === "signup" && !(result.data as { token?: string | null }).token) {
        setNotice(`Check ${email} for a link to verify your address.`);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="w-full">
      {(providers.google || providers.github) && (
        <>
          <div className="flex flex-col gap-3">
            {providers.google && (
              <button type="button" className={`${social} bg-white text-[#1f1f1f] hover:bg-white/90`} onClick={() => continueWith("google")}>
                <GoogleMark />
                Continue with Google
              </button>
            )}
            {providers.github && (
              <button type="button" className={`${social} border border-border hover:bg-panel`} onClick={() => continueWith("github")}>
                Continue with GitHub
              </button>
            )}
          </div>
          <div className="my-6 flex items-center gap-3 text-xs text-muted before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
            or use email
          </div>
        </>
      )}

      <div className="flex border-b border-border" role="tablist">
        <button role="tab" aria-selected={mode === "signin"} className={tab(mode === "signin")} onClick={() => switchMode("signin")}>
          Sign in
        </button>
        <button role="tab" aria-selected={mode === "signup"} className={tab(mode === "signup")} onClick={() => switchMode("signup")}>
          Create account
        </button>
      </div>

      <form onSubmit={submit} className="mt-4 flex flex-col gap-3">
        {mode === "signup" && (
          <label className={label}>
            Display name
            <input className={input} value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" required maxLength={40} />
          </label>
        )}
        <label className={label}>
          Email
          <input className={input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </label>
        {mode !== "forgot" && <label className={label}>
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
        </label>}
        {error && (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="text-sm text-fg" role="status">
            {notice}
          </p>
        )}
        <button className={btn.primary} type="submit" disabled={busy}>
          {busy ? "…" : mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Email me a reset link"}
        </button>
        {passwordReset && mode !== "signup" && (
          <button type="button" className="self-start text-sm text-muted hover:text-fg" onClick={() => switchMode(mode === "forgot" ? "signin" : "forgot")}>
            {mode === "forgot" ? "Back to sign in" : "Forgot password?"}
          </button>
        )}
      </form>
    </div>
  );
}
