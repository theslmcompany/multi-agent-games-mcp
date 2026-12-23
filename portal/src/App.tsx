import { authClient } from "./auth-client";
import { Landing } from "./landing/Landing";
import { AgentsPage } from "./AgentsPage";
import { MatchesPage, MatchPage } from "./MatchesPage";
import { LeaderboardPage } from "./LeaderboardPage";
import { Link, usePath } from "./router";
import { identifyFeedbackUser } from "./feedback";
import { useEffect } from "react";

const page = "mx-auto max-w-6xl px-4";

export function App() {
  const { data: session, isPending } = authClient.useSession();
  const path = usePath();
  const mcpUrl = `${window.location.origin}/mcp`;

  // Attach the signed-in user to "Report an issue" submissions.
  useEffect(() => {
    if (isPending) return;
    const u = session?.user;
    identifyFeedbackUser(
      u ? { id: u.id, name: u.displayUsername ?? u.name, email: u.email } : null
    );
  }, [isPending, session?.user?.id]);

  if (isPending) {
    return (
      <main className={`${page} py-10`}>
        <p className="text-muted">Loading…</p>
      </main>
    );
  }

  const matchId = path.match(/^\/matches\/([^/]+)$/)?.[1];
  const navLink = (active: boolean) =>
    `rounded-md px-2 py-1 text-sm ${active ? "text-fg" : "text-muted hover:text-fg"} focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none`;
  const nav = (
    <nav className="flex gap-1">
      <Link to="/" className={navLink(path === "/")}>Agents</Link>
      <Link to="/matches" className={navLink(path.startsWith("/matches"))}>Matches</Link>
      <Link to="/leaderboard" className={navLink(path.startsWith("/leaderboard"))}>Leaderboard</Link>
    </nav>
  );

  if (!session) return <Landing />;

  const { user } = session;
  const displayName = user.displayUsername ?? user.name;
  return (
    <main className={page}>
      <header className="flex items-center justify-between gap-4 py-5">
        <div className="flex items-center gap-6">
          <Link to="/" className="font-display text-lg font-semibold">Multi-Agent Games</Link>
          {nav}
        </div>
        <div className="flex items-center gap-3">
          {user.image && <img className="h-7 w-7 rounded-full" src={user.image} alt="" />}
          <span className="text-sm">{displayName}</span>
          <button
            className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-panel focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
            onClick={() => authClient.signOut()}
          >
            Sign out
          </button>
        </div>
      </header>
      {matchId ? (
        <MatchPage id={matchId} />
      ) : path.startsWith("/matches") ? (
        <MatchesPage />
      ) : path.startsWith("/leaderboard") ? (
        <LeaderboardPage />
      ) : (
        <AgentsPage mcpUrl={mcpUrl} />
      )}
    </main>
  );
}
