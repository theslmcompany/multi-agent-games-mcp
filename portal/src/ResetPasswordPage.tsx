import { useState, type FormEvent } from "react";
import { authClient } from "./auth-client";
import { Link } from "./router";
import { btn, input } from "./ui";

/** Where the emailed reset link lands: /reset-password?token=... */
export function ResetPasswordPage() {
  const token = new URLSearchParams(window.location.search).get("token");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const result = await authClient.resetPassword({ newPassword: password, token: token! });
    if (result.error) setError(result.error.message ?? "Something went wrong.");
    else setDone(true);
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4 py-10">
      <h1 className="font-display mb-6 text-3xl font-semibold tracking-[-0.01em]">Choose a new password</h1>
      {done ? (
        <p>Your password is changed.</p>
      ) : !token ? (
        <p className="text-danger">This reset link is invalid or has expired.</p>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm text-muted">
            New password
            <input className={input} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required minLength={8} />
          </label>
          {error && <p className="text-sm text-danger" role="alert">{error}</p>}
          <button className={btn.primary} type="submit">Set password</button>
        </form>
      )}
      <Link to="/signin" className="mt-4 text-sm text-muted hover:text-fg">Go to sign in</Link>
    </main>
  );
}
