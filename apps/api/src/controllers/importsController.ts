import type { Context } from "hono";
import type { AppContext } from "../context";
import { importRunSchema } from "@risu/shared/import";
import { currentUser } from "../lib/auth/permissions";
import { parseJsonBody } from "../lib/http/parseBody";
import { pathParam } from "../lib/http/pathParam";
import { getImport, importInfo, runImport, uploadImport } from "../lib/imports/fromFile/imports";

export function getImportInfo(ctx: AppContext) {
  return (c: Context) => c.json(importInfo(ctx.config));
}

/** The file is the raw body (like image uploads), its name the `name` query parameter */
export function postImport(ctx: AppContext) {
  return async (c: Context) => c.json(await uploadImport(ctx, currentUser(c), c.req.raw, c.req.query("name") ?? ""), 201);
}

export function getImportJob(ctx: AppContext) {
  return (c: Context) => c.json(getImport(ctx, currentUser(c), pathParam(c, "id")));
}

export function postImportRun(ctx: AppContext) {
  return async (c: Context) => c.json(runImport(ctx, currentUser(c), pathParam(c, "id"), importRunSchema.parse((await parseJsonBody(c)) ?? {})), 202);
}
