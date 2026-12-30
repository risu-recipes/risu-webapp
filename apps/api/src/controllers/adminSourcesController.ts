import type { Context } from "hono";
import type { AppContext } from "../context";
import { createSourceSchema, previewSourceSchema, updateSourceSchema } from "@risu/shared/source";
import { parseJsonBody } from "../lib/http/parseBody";
import { pathParam } from "../lib/http/pathParam";
import { adminSources, createSource, previewSource, removeSource, toAdminSource, updateSource } from "../lib/sources/adminSources";
import { sourceOrThrow } from "../lib/sources/sources";

export function getAdminSources(ctx: AppContext) {
  return (c: Context) => c.json({ items: adminSources(ctx) });
}

export function getAdminSource(ctx: AppContext) {
  return (c: Context) => c.json(toAdminSource(ctx, sourceOrThrow(ctx, pathParam(c, "key"))));
}

export function postSourcePreview(ctx: AppContext) {
  return async (c: Context) => c.json(await previewSource(ctx, previewSourceSchema.parse(await parseJsonBody(c))));
}

export function postSource(ctx: AppContext) {
  return async (c: Context) => c.json(await createSource(ctx, createSourceSchema.parse(await parseJsonBody(c))), 201);
}

export function patchSource(ctx: AppContext) {
  return async (c: Context) => c.json(updateSource(ctx, pathParam(c, "key"), updateSourceSchema.parse(await parseJsonBody(c))));
}

export function deleteSource(ctx: AppContext) {
  return (c: Context) => {
    removeSource(ctx, pathParam(c, "key"));
    return c.body(null, 204);
  };
}
