import type { Context } from "hono";
import type { AppContext } from "../context";
import { labelInputSchema, labelOrderSchema, labelPatchSchema } from "@risu/shared/label";
import { parseJsonBody } from "../lib/http/parseBody";
import { assertCanBrowse } from "../lib/instance/access";
import { createLabel, deleteLabel, listLabels, reorderLabels, updateLabel } from "../lib/labels/labels";
import { viewerOf } from "../lib/recipes/permissions";

const labelId = (c: Context) => c.req.param("id") ?? "";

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
  return async (c: Context) => c.json(updateLabel(ctx, labelId(c), labelPatchSchema.parse(await parseJsonBody(c))));
}

export function putLabelOrder(ctx: AppContext) {
  return async (c: Context) => c.json(reorderLabels(ctx, labelOrderSchema.parse(await parseJsonBody(c)).ids));
}

export function removeLabel(ctx: AppContext) {
  return (c: Context) => {
    deleteLabel(ctx, labelId(c));
    return c.body(null, 204);
  };
}
