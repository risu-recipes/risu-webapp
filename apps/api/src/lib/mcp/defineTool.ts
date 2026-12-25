import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { ApiKeyScope } from "@risu/shared/apiKey";
import type { z } from "zod";
import type { AppContext } from "../../context";
import type { AuthUser } from "../auth/types";
import type { Logger } from "../logging/logger";
import { hasScope } from "@risu/shared/apiKey";
import { idSchema } from "@risu/shared/schemaParts";
import { isAdmin } from "@risu/shared/user";
import { HTTPException } from "hono/http-exception";
import { ZodError } from "zod";
import { RateLimitedException } from "../http/errors";

/** Who is calling: the user behind the API key and what that key may do */
export interface McpCaller {
  ctx: AppContext;
  user: AuthUser;
  scopes: readonly ApiKeyScope[];
}

/** Structured content must be an object, so lists are wrapped (`{ items }`) */
export type ToolData = Record<string, unknown>;

/** The data for clients that read structured content, and a short text line plus the same data for the ones that only show text */
export function toolResult(summary: string, data: ToolData): CallToolResult {
  return { content: [{ type: "text", text: `${summary}\n${JSON.stringify(data)}` }], structuredContent: data };
}

export function toolError(message: string): CallToolResult {
  return { isError: true, content: [{ type: "text", text: message }] };
}

/**
 * What a model may be told about a failure. Errors we raised on purpose (not found, forbidden, invalid) carry
 * their message; anything else is logged and stays generic, so internals do not leak.
 */
export function describeFailure(error: unknown, log: Logger): string {
  if (error instanceof ZodError) {
    return `Invalid input: ${error.issues.map((issue) => `${issue.path.join(".") || "input"}: ${issue.message}`).join("; ")}`;
  }
  if (error instanceof RateLimitedException) {
    return `${error.message} (retry after ${error.retryAfter} seconds)`;
  }
  if (error instanceof HTTPException && error.status < 500 && error.message) {
    return error.message;
  }
  log.error("mcp", "A tool failed", { error });
  return "Something went wrong on the server";
}

/** The id a tool acted on, for the log; tool inputs name it `id` */
function targetOf(args: unknown): { targetId?: string } {
  const id = (args as { id?: unknown } | null)?.id;
  return typeof id === "string" ? { targetId: id } : {};
}

/** An id in the input of a tool; the description says which tool lists it */
export const idInput = (description: string) => idSchema.describe(description);

interface ToolConfig<S extends z.ZodObject> {
  title: string;
  description: string;
  /** The API key scope the tool needs */
  scope: ApiKeyScope;
  /** More scopes, for a tool that reads or writes in other areas too */
  alsoNeeds?: readonly ApiKeyScope[];
  input: S;
  /** Whether the tool leaves everything as it is (a hint for clients that confirm writes) */
  readOnly: boolean;
  /** Whether a write can delete or overwrite something that was there before */
  destructive?: boolean;
  /** Only for admins: checked on every call, since a key outlives a change of role */
  admin?: boolean;
  /** Whether the tool reaches beyond this server (it fetches a web address), so a client can treat what comes back as foreign */
  openWorld?: boolean;
}

/** Registers a tool that checks the key's scope first and turns failures into tool errors */
export function defineTool<S extends z.ZodObject>(
  server: McpServer,
  caller: McpCaller,
  name: string,
  config: ToolConfig<S>,
  run: (args: z.output<S>) => CallToolResult | Promise<CallToolResult>
): void {
  const scopes = [config.scope, ...(config.alsoNeeds ?? [])];
  // The SDK has already validated the arguments against the schema
  const callback = async (args: z.output<S>): Promise<CallToolResult> => {
    if (config.admin && !isAdmin(caller.user)) {
      return toolError(`Only admins can use ${name}.`);
    }
    const missing = scopes.find((scope) => !hasScope(caller.scopes, scope));
    if (missing) {
      return toolError(`This API key needs the ${missing} scope to use ${name}. Create a key with that scope in the settings.`);
    }
    try {
      const result = await run(args);
      if (config.admin && !config.readOnly && !result.isError) {
        caller.ctx.log.info("admin", `Admin action via MCP: ${name}`, { tool: name, actorId: caller.user.id, ...targetOf(args) });
      }
      return result;
    } catch (error) {
      return toolError(describeFailure(error, caller.ctx.log));
    }
  };
  server.registerTool(
    name,
    {
      title: config.title,
      description: `${config.description} Needs the ${scopes.join(" and ")} ${scopes.length > 1 ? "scopes" : "scope"}.`,
      inputSchema: config.input,
      annotations: { readOnlyHint: config.readOnly, destructiveHint: config.destructive ?? false, openWorldHint: config.openWorld ?? false },
    },
    // The SDK's callback type cannot follow a generic schema
    callback as never
  );
}
