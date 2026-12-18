import type { Label, LabelInput, LabelPatch } from "@risu/shared/label";
import type { AppContext } from "../../context";
import type { LabelRow } from "../../db/schema";
import { liveResources } from "@risu/shared/live";
import { asc, eq, max } from "drizzle-orm";
import { labels } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { publishInstanceChanged } from "../instance/instanceEvents";

type Ctx = Pick<AppContext, "db" | "live">;

function toLabel(row: LabelRow): Label {
  return { id: row.id, text: row.text, color: row.color, icon: row.icon, position: row.position };
}

function findRow(db: Ctx["db"], id: string): LabelRow {
  const row = db.select().from(labels).where(eq(labels.id, id)).get();
  if (!row) {
    throw new CodedHttpException(404, "not_found", "Label not found");
  }
  return row;
}

export function listLabels(db: Ctx["db"]): Label[] {
  return db.select().from(labels).orderBy(asc(labels.position), asc(labels.createdAt), asc(labels.id)).all().map(toLabel);
}

/** New labels go to the end of the list */
export function createLabel(ctx: Ctx, input: LabelInput): Label {
  const last = ctx.db.select({ value: max(labels.position) }).from(labels).get()?.value;
  const row = ctx.db
    .insert(labels)
    .values({ ...input, position: last === null || last === undefined ? 0 : last + 1 })
    .returning()
    .get();
  publishInstanceChanged(ctx, liveResources.labels);
  return toLabel(row);
}

export function updateLabel(ctx: Ctx, id: string, patch: LabelPatch): Label {
  findRow(ctx.db, id);
  const row = ctx.db.update(labels).set(patch).where(eq(labels.id, id)).returning().get();
  publishInstanceChanged(ctx, liveResources.labels);
  return toLabel(row);
}

/** Everyone's assignments of the label go with it (the rows cascade) */
export function deleteLabel(ctx: Ctx, id: string): void {
  findRow(ctx.db, id);
  ctx.db.delete(labels).where(eq(labels.id, id)).run();
  publishInstanceChanged(ctx, liveResources.labels);
}

/** `ids` must name every label exactly once; a stale list from another admin's change is refused */
export function reorderLabels(ctx: Ctx, ids: string[]): Label[] {
  const known = new Set(listLabels(ctx.db).map((label) => label.id));
  if (ids.length !== known.size || new Set(ids).size !== ids.length || ids.some((id) => !known.has(id))) {
    throw new CodedHttpException(409, "conflict", "The list does not match the current labels");
  }
  ctx.db.transaction((tx) => {
    ids.forEach((id, position) => {
      tx.update(labels).set({ position }).where(eq(labels.id, id)).run();
    });
  });
  publishInstanceChanged(ctx, liveResources.labels);
  return listLabels(ctx.db);
}
