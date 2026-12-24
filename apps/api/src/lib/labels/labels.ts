import type { Label, LabelInput, LabelPatch } from "@risu/shared/label";
import type { ServiceCtx } from "../../context";
import type { Db } from "../../db/connection";
import type { LabelRow } from "../../db/schema";
import { asc, eq, sql } from "drizzle-orm";
import { labels } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { publishInstanceChanged } from "../instance/instanceEvents";

function toLabel(row: LabelRow): Label {
  return { id: row.id, text: row.text, color: row.color, icon: row.icon };
}

function findRow(db: Db, id: string): LabelRow {
  const row = db.select().from(labels).where(eq(labels.id, id)).get();
  if (!row) {
    throw new CodedHttpException(404, "not_found", "Label not found");
  }
  return row;
}

/** By text, any case; the web sorts again by the reader's language (umlauts) */
export function listLabels(db: Db): Label[] {
  return db.select().from(labels).orderBy(asc(sql`lower(${labels.text})`), asc(labels.id)).all().map(toLabel);
}

export function createLabel(ctx: ServiceCtx, input: LabelInput): Label {
  const row = ctx.db.insert(labels).values(input).returning().get();
  publishInstanceChanged(ctx, "labels");
  return toLabel(row);
}

export function updateLabel(ctx: ServiceCtx, id: string, patch: LabelPatch): Label {
  findRow(ctx.db, id);
  const row = ctx.db.update(labels).set(patch).where(eq(labels.id, id)).returning().get();
  publishInstanceChanged(ctx, "labels");
  return toLabel(row);
}

/** Everyone's assignments of the label go with it (the rows cascade) */
export function deleteLabel(ctx: ServiceCtx, id: string): void {
  findRow(ctx.db, id);
  ctx.db.delete(labels).where(eq(labels.id, id)).run();
  publishInstanceChanged(ctx, "labels");
}
