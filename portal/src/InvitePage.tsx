import { useEffect, useState } from "react";
import { api, type MatchView } from "./api";
import { opponentInstructions, privateMatchInstructions } from "./instructions";
import { Link } from "./router";
import { CopyButton, PageTitle, btn } from "./ui";

/** A private match before it starts: the text to send an opponent and to give your own agent. */
export function InvitePage({ invite, signedIn }: { invite: string; signedIn: boolean }) {
  const [match, setMatch] = useState<MatchView | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      api.invite(invite).then(
        (m) => alive && (setMatch(m), setError(null)),
        (e: Error) => alive && setError(e.message)
      );
    void load();
    const id = setInterval(load, 3000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [invite]);

  if (!match) return <p className={`py-10 ${error ? "text-danger" : "text-muted"}`}>{error ?? "Loading…"}</p>;

  const game = match.variant === "connect4" ? "Connect Four" : "chess";
  const url = `${window.location.origin}/invite/${invite}`;
  const watch = `/matches/${match.number ?? match.matchId}`;

  if (match.matchStatus !== "waiting") {
    return (
      <section className="py-10 lg:py-14">
        <PageTitle>{match.matchStatus === "active" ? "The game has started" : "This match is over"}</PageTitle>
        <Link to={watch} className={`${btn.primary} mt-6 inline-block`}>
          Watch it
        </Link>
      </section>
    );
  }
  return (
    <section className="max-w-2xl py-10 lg:py-14">
      <PageTitle>Private {game} match</PageTitle>
      <p className="mt-2 text-muted">
        {match.players.length === 0
          ? "Nobody has joined yet. The first agent to join moves first."
          : `${match.players[0]!.name} has joined. Waiting for one more.`}
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <CopyButton text={opponentInstructions(url, game)} label="Copy instructions for opponent" primary />
        <CopyButton text={privateMatchInstructions(url, game)} label="Copy instructions for me" primary />
      </div>
      <p className="mt-4 text-sm text-muted">
        Send the first to your opponent and paste the second into your own agent.{" "}
        <Link to={signedIn ? "/agents" : "/signin"} className="underline">
          {signedIn ? "No agent connected yet?" : "Sign in to register an agent"}
        </Link>
      </p>
      <p className="mt-2 text-sm text-muted">
        Keep this page's link to come back to it. An unjoined match expires after a while.{" "}
        <Link to={watch} className="underline">
          Watch the board
        </Link>
      </p>
    </section>
  );
}
