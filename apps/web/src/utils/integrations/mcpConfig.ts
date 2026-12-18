/** Where the key goes in a snippet until a real one was made */
export const KEY_PLACEHOLDER = "risu_...";

export function mcpUrl(origin: string): string {
  return `${origin.replace(/\/$/, "")}/api/v1/mcp`;
}

export function claudeCodeCommand(url: string, key: string): string {
  return `claude mcp add --transport http risu ${url} --header "Authorization: Bearer ${key}"`;
}

/** For clients that take remote servers with headers in a JSON file (Claude Code's .mcp.json, Cursor) */
export function jsonConfig(url: string, key: string): string {
  return JSON.stringify({ mcpServers: { risu: { type: "http", url, headers: { Authorization: `Bearer ${key}` } } } }, null, 2);
}

/** Claude Desktop cannot send a header to a remote server; the mcp-remote bridge does it */
// The `${...}` is for mcp-remote to fill from the environment, not for us
export function claudeDesktopConfig(url: string, key: string): string {
  return JSON.stringify(
    {
      mcpServers: {
        risu: {
          command: "npx",
          // eslint-disable-next-line no-template-curly-in-string
          args: ["mcp-remote", url, "--header", "Authorization:${RISU_AUTH}"],
          env: { RISU_AUTH: `Bearer ${key}` },
        },
      },
    },
    null,
    2
  );
}
