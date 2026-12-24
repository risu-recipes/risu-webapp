import type { Context } from "hono";
import type { AppContext } from "../context";
import { labelInputSchema, labelPatchSchema } from "@risu/shared/label";
import { viewerOf } from "../lib/auth/permissions";
import { parseJsonBody } from "../lib/http/parseBody";
import { pathParam } from "../lib/http/pathParam";
import { assertCanBrowse } from "../lib/instance/access";
import { createLabel, deleteLabel, listLabels, updateLabel } from "../lib/labels/labels";

/** Open to visitors while public content is on */
export function getLabels(ctx: AppContext) {
  return (c: Context) => {
    assertCanBrowse(ctx, viewerOf(c));
    return c.json(listLabels(ctx.db));
  };
}

export function postLabel(ctx: AppContext) {
  return async (c: Context) => c.json(createLabel(ctx, labelInputSchema.parse(await parseJsonBody(c))), 201);
}

export function patchLabel(ctx: AppContext) {
  return async (c: Context) => c.json(updateLabel(ctx, pathParam(c, "id"), labelPatchSchema.parse(await parseJsonBody(c))));
}

export function removeLabel(ctx: AppContext) {
  return (c: Context) => {
    deleteLabel(ctx, pathParam(c, "id"));
    return c.body(null, 204);
  };
}
