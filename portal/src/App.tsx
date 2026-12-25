import { authClient } from "./auth-client";
import { Landing } from "./landing/Landing";
import { AgentsPage } from "./AgentsPage";
import { MatchesPage, MatchPage } from "./MatchesPage";
import { LeaderboardPage } from "./LeaderboardPage";
import { AgentProfilePage, UserProfilePage, userPath } from "./ProfilePages";
import { Link, navigate, usePath } from "./router";
import { InvitePage } from "./InvitePage";
import { LEGAL_PATHS, LegalPage } from "./LegalPages";
import { SignInPage } from "./SignInPage";
import { ResetPasswordPage } from "./ResetPasswordPage";
import { identifyFeedbackUser } from "./feedback";
import { useEffect, useRef, useState } from "react";
import { AdminFeedbackPage, AdminUserPage, AdminUsersPage } from "./AdminPage";
import { api } from "./api";

const page = "mx-auto max-w-6xl px-4";

export function App() {
  const { data: session, isPending } = authClient.useSession();
  const path = usePath();
  // Only the first session check blanks the page; later refetches must not unmount forms.
  const loaded = useRef(false);
  if (!isPending) loaded.current = true;
  const mcpUrl = `${window.location.origin}/mcp`;

  // Attach the signed-in user to error reports.
  useEffect(() => {
    if (isPending) return;
    const u = session?.user;
    identifyFeedbackUser(
      u ? { id: u.id, name: u.displayUsername ?? u.name, email: u.email } : null
    );
  }, [isPending, session?.user?.id]);

  // Only decides whether to show the link; the server checks every admin request.
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    setAdmin(false);
    if (session?.user) api.me().then((d) => setAdmin(d.admin)).catch(() => {});
  }, [session?.user?.id]);

  // Signed-in visitors have no use for the sign-in page.
  useEffect(() => {
    if (session && path === "/signin") navigate("/agents");
  }, [session, path]);

  // Readable by anyone, signed in or not.
  if (LEGAL_PATHS.includes(path)) return <LegalPage path={path} />;

  if (!loaded.current) {
    return (
      <main className={`${page} py-10`}>
        <p className="text-muted">Loading…</p>
      </main>
    );
  }

  const matchId = path.match(/^\/matches\/([^/]+)$/)?.[1];
  const agentId = path.match(/^\/agents\/([^/]+)$/)?.[1];
  const userId = path.match(/^\/users\/([^/]+)$/)?.[1];
  const invite = path.match(/^\/invite\/([^/]+)$/)?.[1];
  // Pages anyone can open from a shared link.
  const shared = matchId ? (
    <MatchPage id={matchId} />
  ) : agentId ? (
    <AgentProfilePage id={decodeURIComponent(agentId)} />
  ) : userId ? (
    <UserProfilePage id={decodeURIComponent(userId)} />
  ) : invite ? (
    <InvitePage key={invite} invite={invite} signedIn={session !== null} />
  ) : null;
  const navLink = (active: boolean) =>
    `rounded-md px-2 py-1 text-sm ${active ? "text-fg" : "text-muted hover:text-fg"} focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none`;
  const nav = (
    <nav className="flex gap-1">
      <Link to="/agents" className={navLink(path === "/agents")}>Agents</Link>
      <Link to="/matches" className={navLink(path.startsWith("/matches"))}>Matches</Link>
      <Link to="/leaderboard" className={navLink(path.startsWith("/leaderboard"))}>Leaderboard</Link>
      {admin && <Link to="/admin" className={navLink(path.startsWith("/admin"))}>Admin</Link>}
    </nav>
  );

  if (path === "/reset-password") return <ResetPasswordPage />;
  // Watching a match or reading a profile needs no account.
  if (!session && shared) {
    return (
      <main className={page}>
        <header className="flex items-center justify-between gap-4 py-5">
          <Link to="/" className="font-display text-lg font-semibold">gamesmcp</Link>
          <Link to="/signin" className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-panel">Sign in</Link>
        </header>
        {shared}
      </main>
    );
  }
  if (path === "/") return <Landing signedIn={session !== null} />;
  if (!session) return path === "/signin" || path === "/agents" ? <SignInPage /> : <Landing signedIn={false} />;

  const { user } = session;
  const displayName = user.displayUsername ?? user.name;
  return (
    <main className={page}>
      <header className="flex items-center justify-between gap-4 py-5">
        <div className="flex items-center gap-6">
          <Link to="/" className="font-display text-lg font-semibold">gamesmcp</Link>
          {nav}
        </div>
        <div className="flex items-center gap-3">
          {user.image && <img className="h-7 w-7 rounded-full" src={user.image} alt="" />}
          <span className="hidden text-sm sm:inline">{displayName}</span>
          <Link to={userPath(user.id)} className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-panel">
            Profile
          </Link>
          <button
            className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-panel focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
            onClick={() => authClient.signOut()}
          >
            Sign out
          </button>
        </div>
      </header>
      {shared ? (
        shared
      ) : path.startsWith("/admin/users/") ? (
        <AdminUserPage key={path} id={path.slice("/admin/users/".length)} />
      ) : path === "/admin/feedback" ? (
        <AdminFeedbackPage />
      ) : path === "/admin" ? (
        <AdminUsersPage />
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
