import type { Label, LabelInput, LabelPatch } from "@risu/shared/label";
import type { AppContext } from "../../context";
import type { LabelRow } from "../../db/schema";
import { liveResources } from "@risu/shared/live";
import { asc, eq, sql } from "drizzle-orm";
import { labels } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { publishInstanceChanged } from "../instance/instanceEvents";

type Ctx = Pick<AppContext, "db" | "live">;

function toLabel(row: LabelRow): Label {
  return { id: row.id, text: row.text, color: row.color, icon: row.icon };
}

function findRow(db: Ctx["db"], id: string): LabelRow {
  const row = db.select().from(labels).where(eq(labels.id, id)).get();
  if (!row) {
    throw new CodedHttpException(404, "not_found", "Label not found");
  }
  return row;
}

/** By text, any case; the web sorts again by the reader's language (umlauts) */
export function listLabels(db: Ctx["db"]): Label[] {
  return db.select().from(labels).orderBy(asc(sql`lower(${labels.text})`), asc(labels.id)).all().map(toLabel);
}

export function createLabel(ctx: Ctx, input: LabelInput): Label {
  const row = ctx.db.insert(labels).values(input).returning().get();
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
