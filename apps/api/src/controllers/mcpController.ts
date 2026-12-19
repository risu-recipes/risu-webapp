import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { AppContext } from "../context";
import { readRequestBody, requestBodyTooLargeMessage } from "@modelcontextprotocol/sdk/server/requestBody.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { assertActiveUser } from "../lib/auth/permissions";
import { CodedHttpException } from "../lib/http/errors";
import { maxJsonBodyBytes } from "../lib/http/jsonBodyLimit";
import { createMcpServer } from "../lib/mcp/createMcpServer";

/** MCP clients authenticate with an API key or an OAuth access token; a session cookie is not enough here (the WWW-Authenticate header comes from mcpAuthChallenge) */
export function postMcp(ctx: AppContext) {
  return async (c: Context) => {
    const key = c.get("apiKey");
    if (!key) {
      throw new CodedHttpException(401, "unauthorized", "Connect over OAuth, or send an API key as Authorization: Bearer risu_...");
    }
    const user = assertActiveUser(c.get("user"));
    // The SDK would read up to 4 MB; tools take the same bodies as REST, so the same limit holds
    const body = await readRequestBody(c.req.raw, maxJsonBodyBytes);
    if (body.tooLarge) {
      return jsonRpcError(c, 413, -32000, requestBodyTooLargeMessage(maxJsonBodyBytes));
    }
    let message: unknown;
    try {
      message = JSON.parse(body.text);
    } catch {
      return jsonRpcError(c, 400, -32700, "Parse error: Invalid JSON");
    }
    // The rate limit counts requests, so a batch of many calls in one request would slip past it
    if (Array.isArray(message)) {
      return jsonRpcError(c, 400, -32600, "Batches are not supported: send one JSON-RPC message per request");
    }
    // Stateless: a server and transport per request, plain JSON answers, no sessions to keep
    const server = createMcpServer({ ctx, user, scopes: key.scopes });
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    await server.connect(transport);
    try {
      return await transport.handleRequest(c.req.raw, { parsedBody: message });
    } finally {
      await server.close();
    }
  };
}

function jsonRpcError(c: Context, status: ContentfulStatusCode, code: number, message: string) {
  return c.json({ jsonrpc: "2.0", error: { code, message }, id: null }, status);
}

/** The server never pushes messages, so there is no stream to open (GET) or session to end (DELETE) */
export function methodNotAllowed(c: Context) {
  c.header("Allow", "POST");
  return c.json({ error: "validation_failed", message: "Use POST" }, 405);
}
