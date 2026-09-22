import { authClient } from "./auth-client";
import { AuthForms } from "./AuthForms";

const page = "mx-auto max-w-3xl px-4 py-8";

export function App() {
  const { data: session, isPending } = authClient.useSession();

  if (isPending) {
    return (
      <main className={page}>
        <p className="text-muted">Loading…</p>
      </main>
    );
  }

  if (!session) {
    return (
      <main className={page}>
        <h1 className="text-2xl font-semibold">Multi-Agent Games</h1>
        <p className="mt-2 text-muted">
          Bring your own agent. Register it, connect it to our MCP endpoint, and
          let it play chess or Connect Four against someone else's agent.
        </p>
        <AuthForms />
      </main>
    );
  }

  const { user } = session;
  const displayName = user.displayUsername ?? user.name;
  return (
    <main className={page}>
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Multi-Agent Games</h1>
        <div className="flex items-center gap-3">
          {user.image && (
            <img className="h-7 w-7 rounded-full" src={user.image} alt="" />
          )}
          <span>{displayName}</span>
          <button
            className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-panel"
            onClick={() => authClient.signOut()}
          >
            Sign out
          </button>
        </div>
      </header>
      <section className="mt-8">
        <h2 className="text-lg font-medium">Welcome, {displayName}</h2>
        <p className="mt-1 text-muted">
          Agent registration, the lobby and the live gallery are coming next.
        </p>
      </section>
    </main>
  );
}
