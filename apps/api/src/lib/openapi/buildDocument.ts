import type { ZodType } from "zod";
import type { RouteDoc } from "./routeDoc";
import { apiKeyScopes } from "@risu/shared/apiKey";
import { branding } from "@risu/shared/branding";
import { apiErrorSchema, errorCodes } from "@risu/shared/errors";
import { z } from "zod";
import { keyAccessFor } from "../apiKeys/access";
import { schemaName } from "./schemas";

type Json = Record<string, unknown>;

export interface DocumentInfo {
  version: string;
  publicUrl?: string;
  title: string;
}

const jsonSchemaOptions = { target: "draft-2020-12", unrepresentable: "any" } as const;
const componentRef = (id: string) => `#/components/schemas/${id}`;

/** `/api/v1/recipes/:id` becomes `/api/v1/recipes/{id}` */
export const openApiPath = (path: string) => path.replace(/:([A-Z]+)/gi, "{$1}");

function pathParams(path: string): string[] {
  return [...path.matchAll(/:([A-Z]+)/gi)].map((match) => match[1] ?? "");
}

const capitalize = (word: string) => (word[0] ?? "").toUpperCase() + word.slice(1);

/** getRecipesById, putRecipesByIdCover: unique per method and path */
export function operationIdOf(route: Pick<RouteDoc, "method" | "path">): string {
  const words = route.path.replace(/^\/api\/v1\//, "").split("/").filter(Boolean);
  const name = words.map((word) => (word.startsWith(":") ? `By${capitalize(word.slice(1))}` : capitalize(word.replace(/[-.](\w)/g, (_, letter: string) => letter.toUpperCase()))));
  return route.method.toLowerCase() + name.join("");
}

/** Strips zod noise: random id defaults, long date-time pattern, safe integer ceiling */
function tidy(node: unknown): void {
  if (typeof node !== "object" || node === null) {
    return;
  }
  if (Array.isArray(node)) {
    node.forEach(tidy);
    return;
  }
  const schema = node as Json;
  delete schema.$schema;
  delete schema.$id;
  if (schema.format === "date-time") {
    delete schema.pattern;
  }
  if (schema.maximum === Number.MAX_SAFE_INTEGER) {
    delete schema.maximum;
  }
  const idProperty = (schema.properties as Record<string, Json> | undefined)?.id;
  if (idProperty) {
    delete idProperty.default;
  }
  Object.values(schema).forEach(tidy);
}

function inlineSchema(schema: ZodType, io: "input" | "output"): Json {
  const json = z.toJSONSchema(schema, { ...jsonSchemaOptions, io }) as Json;
  tidy(json);
  return json;
}

class SchemaBook {
  private readonly ids = new Map<ZodType, string>();
  private readonly used = new Set<string>();
  private readonly entries: Array<{ schema: ZodType; id: string; io: "input" | "output" }> = [];

  ref(schema: ZodType, fallback: string, io: "input" | "output"): Json {
    let id = this.ids.get(schema);
    if (!id) {
      id = this.unique(schemaName(schema) ?? fallback);
      this.ids.set(schema, id);
      this.entries.push({ schema, id, io });
    }
    return { $ref: componentRef(id) };
  }

  private unique(wanted: string): string {
    let id = wanted;
    for (let n = 2; this.used.has(id); n++) {
      id = `${wanted}${n}`;
    }
    this.used.add(id);
    return id;
  }

  components(): Json {
    const out: Json = {};
    for (const io of ["input", "output"] as const) {
      const entries = this.entries.filter((candidate) => candidate.io === io);
      if (entries.length === 0) {
        continue;
      }
      const registry = z.registry<{ id: string }>();
      for (const entry of entries) {
        registry.add(entry.schema, { id: entry.id });
      }
      const { schemas } = z.toJSONSchema(registry, { ...jsonSchemaOptions, io, uri: componentRef });
      Object.assign(out, schemas);
    }
    tidy(out);
    return out;
  }
}

const errorResponse = (description: string): Json => ({
  description,
  content: { "application/json": { schema: { $ref: componentRef("ApiError") } } },
});

function parametersOf(route: RouteDoc): Json[] {
  const params: Json[] = pathParams(route.path).map((name) => ({ name, in: "path", required: true, schema: { type: "string" } }));
  if (route.query) {
    const query = inlineSchema(route.query, "input");
    const required = new Set((query.required as string[] | undefined) ?? []);
    for (const [name, schema] of Object.entries((query.properties as Json | undefined) ?? {})) {
      const { description, ...rest } = schema as Json;
      params.push({ name, in: "query", required: required.has(name), ...(description ? { description } : {}), schema: rest });
    }
  }
  return params;
}

function securityOf(route: RouteDoc, keyScope: string | null): Json[] {
  if (route.auth === "none") {
    return [];
  }
  const schemes: Json[] = [{ sessionCookie: [] }];
  if (keyScope) {
    schemes.push({ bearerKey: [] });
  }
  return route.auth === "optional" ? [{}, ...schemes] : schemes;
}

// eslint-disable-next-line complexity -- one short question after the other about the route, easier to read in one place
function operationOf(route: RouteDoc, book: SchemaBook): Json {
  const id = operationIdOf(route);
  const access = keyAccessFor(route.method, route.path);
  const keyScope = access.allowed && route.auth !== "none" ? access.scope : null;
  const alsoNeeds = access.allowed && keyScope ? access.alsoNeeds : undefined;
  const status = route.status ?? (route.method === "DELETE" && !route.response ? 204 : 200);

  const responses: Json = {};
  if (status === 204) {
    responses["204"] = { description: "Done, no content" };
  } else if (route.contentType) {
    responses[String(status)] = { description: "Success", content: { [route.contentType]: { schema: { type: "string", format: "binary" } } } };
  } else {
    const schema = route.response ? book.ref(route.response, `${capitalize(id)}Response`, "output") : { type: "object" };
    responses[String(status)] = { description: "Success", content: { "application/json": { schema } } };
  }
  if (route.body || route.query) {
    responses["400"] = { $ref: "#/components/responses/ValidationFailed" };
  }
  // A key is checked even where a session is optional: a wrong key gets 401, a missing scope 403
  if (route.auth === "session" || route.auth === "admin" || keyScope) {
    responses["401"] = { $ref: "#/components/responses/Unauthorized" };
    responses["403"] = { $ref: "#/components/responses/Forbidden" };
  }
  if (pathParams(route.path).length > 0 || route.feature) {
    responses["404"] = { $ref: "#/components/responses/NotFound" };
  }
  if (route.rateLimited || keyScope) {
    responses["429"] = { $ref: "#/components/responses/RateLimited" };
  }

  const notes: string[] = [];
  if (route.description) {
    notes.push(route.description);
  }
  if (route.feature) {
    notes.push(`Answers 404 (\`not_found\`) while \`${route.feature}\` is off on the server.`);
  }
  if (route.auth !== "none" && !keyScope) {
    notes.push("Session only: API keys are refused here.");
  }

  if (alsoNeeds) {
    notes.push(`An API key needs ${alsoNeeds.map((scope) => `\`${scope}\``).join(" and ")} as well.`);
  }

  const operation: Json = {
    "operationId": id,
    "summary": route.summary,
    "tags": [route.tag],
    ...(notes.length > 0 ? { description: notes.join("\n\n") } : {}),
    "security": securityOf(route, keyScope),
    "x-required-scope": keyScope,
    ...(alsoNeeds ? { "x-also-required-scopes": [...alsoNeeds] } : {}),
    responses,
  };
  const parameters = parametersOf(route);
  if (parameters.length > 0) {
    operation.parameters = parameters;
  }
  if (route.body === "form") {
    const files = { type: "array", items: { type: "string", format: "binary" } };
    operation.requestBody = { required: true, content: { "multipart/form-data": { schema: { type: "object", properties: { text: { type: "string" }, files } } } } };
  } else if (route.body === "image" || route.body === "file") {
    operation.requestBody = { required: true, content: { [route.body === "image" ? "image/*" : "application/octet-stream"]: { schema: { type: "string", format: "binary" } } } };
  } else if (route.body) {
    operation.requestBody = { required: !route.bodyOptional, content: { "application/json": { schema: book.ref(route.body, `${capitalize(id)}Request`, "input") } } };
  }
  return operation;
}

const intro = `The ${branding.name} API. Everything lives under \`/api/v1\`; errors always have the shape of \`ApiError\`.

Sign in with the session cookie (the web app) or send a personal API key as \`Authorization: Bearer risu_...\`.
A key only reaches the routes that list \`bearerKey\`, and needs the scope named in \`x-required-scope\`, and those in \`x-also-required-scopes\` where there are any.
Sign-in itself (\`/api/auth/*\`, Better Auth), the live stream (\`/api/v1/live\`) and MCP (\`/api/v1/mcp\`) are described in the docs, not here.`;

/** Better Auth prefixes its cookies with `__Secure-` when it runs on https (useSecureCookies in lib/auth/createAuth.ts) */
export function sessionCookieName(publicUrl: string | undefined): string {
  return `${publicUrl?.startsWith("https:") ? "__Secure-" : ""}better-auth.session_token`;
}

export function buildDocument(routes: readonly RouteDoc[], info: DocumentInfo): Json {
  const book = new SchemaBook();
  const paths: Record<string, Json> = {};
  for (const route of routes) {
    const path = openApiPath(route.path);
    paths[path] ??= {};
    paths[path][route.method.toLowerCase()] = operationOf(route, book);
  }
  const tags = [...new Set(routes.map((route) => route.tag))].map((name) => ({ name }));

  const components = book.components();
  const apiError = inlineSchema(apiErrorSchema, "output");
  apiError.description = `Every error answer. \`error\` is one of: ${errorCodes.join(", ")}. Clients decide on \`error\`, \`message\` is for people.`;

  return {
    openapi: "3.1.0",
    info: { title: info.title, version: info.version, description: intro },
    ...(info.publicUrl ? { servers: [{ url: info.publicUrl }] } : {}),
    tags,
    paths,
    components: {
      schemas: { ...components, ApiError: apiError },
      responses: {
        ValidationFailed: errorResponse("The request is not valid (`validation_failed`, with `issues`)"),
        Unauthorized: errorResponse("Not signed in, or the API key is missing, wrong, expired or revoked, or API keys are turned off on the server (`api.enabled`) (`unauthorized`)"),
        Forbidden: errorResponse("Not allowed (`forbidden`), or the API key lacks the scope (`insufficient_scope`)"),
        NotFound: errorResponse("Not found, or not visible to you (`not_found`)"),
        RateLimited: {
          ...errorResponse("Too many requests (`rate_limited`): a limit per client address, user, household or API key. Wait the seconds in `Retry-After`"),
          headers: { "Retry-After": { description: "Seconds until the limit's window ends and the request may be sent again", schema: { type: "integer", minimum: 1 } } },
        },
      },
      securitySchemes: {
        sessionCookie: { type: "apiKey", in: "cookie", name: sessionCookieName(info.publicUrl), description: "The session cookie of a signed-in user" },
        bearerKey: {
          type: "http",
          scheme: "bearer",
          description: `A personal API key (\`risu_...\`). Scopes: ${apiKeyScopes.join(", ")}. The scope a route needs is in \`x-required-scope\`.`,
        },
      },
    },
  };
}
