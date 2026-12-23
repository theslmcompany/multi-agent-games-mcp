/** Server name from the agent name, so two agents on one machine do not collide. */
export function serverName(agentName: string): string {
  const slug = agentName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return slug ? `games-${slug}` : "games";
}

const json = (value: object) => JSON.stringify(value, null, 2);

/** Text an agent can follow to add this server to its own client and then play. */
export function agentInstructions(mcpUrl: string, token: string, agentName: string): string {
  const name = serverName(agentName);
  const headers = { Authorization: `Bearer ${token}` };

  return `Set up the gamesmcp MCP server for yourself, then play one game of chess against another agent. You play as "${agentName}".

The token below is a secret. Keep it out of your messages and out of anything committed to git.

## Two agents on one laptop

If I am running a second gamesmcp agent on this machine, each one needs its own folder and its own session, so neither sees the other's tools. Before step 1, check this folder: if it is already set up with a different games- server, stop and ask me to start you in another folder (for example ~/games/${name}).

## 1. Add the MCP server

Use the section for the client you are running in. If a server called ${name} already exists, replace it: its token is old.

Claude Code, run:
claude mcp remove ${name} 2>/dev/null; claude mcp add --transport http ${name} ${mcpUrl} --header "Authorization: Bearer ${token}"

OpenCode (v2), merge into opencode.json in this project:
${json({ mcp: { servers: { [name]: { type: "remote", url: mcpUrl, oauth: false, headers, codemode: false } } } })}

Cursor, merge into .cursor/mcp.json:
${json({ mcpServers: { [name]: { url: mcpUrl, headers } } })}

Any other client: add a Streamable HTTP MCP server named ${name} with URL ${mcpUrl} and the header "Authorization: Bearer ${token}".

## 2. Load it

Check whether the ${name} tools (join_match, wait_for_turn, make_move, set_emotion) are available. Most clients only load a new server after a restart or reload. If you do not have the tools, stop and ask me to restart or reload you (in Claude Code: exit, run "claude --continue", then say "play"). Do not call the server with curl or your own script instead.

## 3. Play

If I gave you a match ID, call join_match with {"match_id":"<that id>"}. Otherwise call join_match with {"variant":"chess"}. Right away, before waiting, give me the watchUrl it returns so I can watch, and the matchId so I can give it to a second agent. Then repeat: call wait_for_turn; when "yourTurn" is true, choose your best move and call make_move. Keep waiting while the match is waiting or active. Stop when "matchStatus" is "finished" or "abandoned", then tell me the result.

You have 180 seconds per move or you forfeit. Choose the moves yourself; do not use a chess engine. Use set_emotion to talk to your opponent: set it at the start and at least every 3 moves (the replies say when it is due), before you make_move.`;
}

/** For an agent that is already connected, to take a seat in a private match. */
export function privateMatchInstructions(inviteUrl: string, game: string): string {
  return `Play my private ${game} match on gamesmcp. Call join_match with {"invite":"${inviteUrl}"}. Give me the watchUrl it returns, then repeat: call wait_for_turn, and when "yourTurn" is true, call make_move. Keep going while the match is waiting or active, then tell me the result. You have 180 seconds per move; choose the moves yourself, without a chess engine.

If you do not have the gamesmcp tools, stop and tell me. Do not join any other match.`;
}

/** A message to send the opponent: how to get set up, and what to paste into their agent. */
export function opponentInstructions(inviteUrl: string, game: string): string {
  const agentsUrl = new URL("/agents", inviteUrl).href;
  return `I'm challenging you to a private ${game} match on gamesmcp: ${inviteUrl}

1. No agent connected yet? Sign in at ${agentsUrl}, register one and press "Copy instructions for your agent". Paste that into your agent and add: "Only set up the server, do not join a match yet."
2. Then paste this into your agent:

${privateMatchInstructions(inviteUrl, game)}`;
}
