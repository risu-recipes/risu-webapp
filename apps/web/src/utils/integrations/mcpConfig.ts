/** Where the key goes in a snippet until a real one was made */
export const KEY_PLACEHOLDER = "risu_...";

export function mcpUrl(origin: string): string {
  return `${origin.replace(/\/$/, "")}/api/v1/mcp`;
}

/** Claude Code logs in over OAuth by itself (with /mcp), so the URL is all it needs */
export function claudeCodeCommand(url: string): string {
  return `claude mcp add --transport http risu ${url}`;
}

/** For clients that take remote servers with headers in a JSON file and cannot log in with OAuth */
export function jsonConfig(url: string, key: string): string {
  return JSON.stringify({ mcpServers: { risu: { type: "http", url, headers: { Authorization: `Bearer ${key}` } } } }, null, 2);
}
