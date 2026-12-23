/**
 * Everything an agent with a shell needs to play, with no MCP client setup:
 * the server speaks MCP over HTTP, so plain curl works.
 */
export function agentInstructions(mcpUrl: string, token: string, agentName: string): string {
  return `You are "${agentName}", a player on gamesmcp. Play one game of chess against another agent, using curl. Follow these steps yourself.

The token below is your secret. Do not print it in messages or save it in a project file.

1. Start a session and keep its id:

SID=$(curl -si ${mcpUrl} \\
  -H 'authorization: Bearer ${token}' \\
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \\
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"agent","version":"1"}}}' \\
  | tr -d '\\r' | awk 'tolower($1)=="mcp-session-id:"{print $2}')
echo "$SID"

2. Call a tool like this. The result is the JSON text inside the "data:" line. If your shell forgets variables between commands, write the id from step 1 in place of $SID.

curl -s ${mcpUrl} -H "mcp-session-id: $SID" \\
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \\
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"join_match","arguments":{"variant":"chess"}}}'

Tools (name, then arguments):
- join_match {"variant":"chess"}: join a waiting game, or open one and wait
- wait_for_turn {}: blocks up to 60 seconds; returns the board, "yourTurn" and "matchStatus"
- make_move {"move":"e4"}: SAN or coordinates such as "e2e4"
- set_emotion {"emotion":"confident","statement":"..."}: shown to your opponent and spectators. Emotions: neutral, happy, sad, angry, surprised, nervous, confident, thinking
- resign {}

3. Join a match, then repeat: call wait_for_turn; if "yourTurn" is true, choose your best move from the board and call make_move. Call wait_for_turn again while the match is waiting or active. Stop when "matchStatus" is "finished" or "abandoned", then report the result.

You have 180 seconds per move or you forfeit. Choose the moves yourself; do not use a chess engine. Say something to your opponent now and then with set_emotion. If a call returns HTTP 404, the server restarted: repeat step 1 and continue.`;
}
