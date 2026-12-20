import type { CalendarFeed } from "@risu/shared/mealPlan";
import type { DbConfigCtx } from "../../context";
import type { RecipeRow } from "../../db/schema";
import { Buffer } from "node:buffer";
import { createHash, randomBytes } from "node:crypto";
import { branding } from "@risu/shared/branding";
import { addDays, dateInZone } from "@risu/shared/calendarDate";
import { and, eq, inArray } from "drizzle-orm";
import { calendarFeeds, households, mealPlans, recipes, user as userTable } from "../../db/schema";
import { isBanned } from "../auth/permissions";
import { mailLocale } from "../email/templates";
import { activeOwnerOf } from "../households/activeOwner";
import { readSettings } from "../instance/settings";
import { hashToken } from "../invites/invites";
import { readerFor } from "../recipes/permissions";
import { entryRowsIn } from "./entries";
import { feedSlotName, feedTexts } from "./feedText";
import { decryptToken, encryptToken } from "./feedToken";
import { buildCalendar } from "./ics";
import { slotsOf, timezoneOf } from "./plans";

/** The feed shows a week back and, as far as a plan can fill ahead, four weeks forward */
export const feedDaysBack = 7;
export const feedDaysAhead = 28;

const publicUrl = (ctx: DbConfigCtx) => ctx.config.server.public_url.replace(/\/+$/, "");
const feedUrl = (ctx: DbConfigCtx, token: string) => `${publicUrl(ctx)}/api/v1/calendar/${token}.ics`;

/** Off, or on with the link. A feed made under another auth secret cannot be read any more and counts as off */
export function getCalendarFeed(ctx: DbConfigCtx, userId: string): CalendarFeed {
  const row = ctx.db.select().from(calendarFeeds).where(eq(calendarFeeds.userId, userId)).get();
  const token = row ? decryptToken(ctx.config.auth.secret, row.tokenCipher) : null;
  return row && token ? { enabled: true, url: feedUrl(ctx, token), createdAt: row.createdAt.toISOString() } : { enabled: false, url: null, createdAt: null };
}

/** Creates the feed link, or renews it (the old link stops working at once) */
export function renewCalendarFeed(ctx: DbConfigCtx, userId: string): CalendarFeed {
  const token = randomBytes(32).toString("base64url");
  const values = { userId, tokenHash: hashToken(token), tokenCipher: encryptToken(ctx.config.auth.secret, token), createdAt: new Date() };
  const { userId: _userId, ...changes } = values;
  const row = ctx.db.insert(calendarFeeds).values(values).onConflictDoUpdate({ target: calendarFeeds.userId, set: changes }).returning().get();
  return { enabled: true, url: feedUrl(ctx, token), createdAt: row.createdAt.toISOString() };
}

export function disableCalendarFeed(ctx: DbConfigCtx, userId: string): void {
  ctx.db.delete(calendarFeeds).where(eq(calendarFeeds.userId, userId)).run();
}

export interface RenderedFeed {
  body: string;
  etag: string;
}

/**
 * The feed of the token's owner, or null for an unknown, renewed or unreadable token, a banned user (deleted users take their
 * feed row with them). It shows the plan the owner currently sees, and only what the owner may read: entries of
 * recipes they cannot open are left out, manual entries show their text, in the owner's language. The ETag is a
 * hash of the body, so it changes with anything the calendar shows (entries, recipe titles, the moving date window).
 */
export function renderCalendarFeed(ctx: DbConfigCtx, token: string, now = new Date()): RenderedFeed | null {
  const feed = ctx.db.select().from(calendarFeeds).where(eq(calendarFeeds.tokenHash, hashToken(token))).get();
  const owner = feed ? ctx.db.select().from(userTable).where(eq(userTable.id, feed.userId)).get() : undefined;
  // The stored token must decrypt to the one asked for: after the auth secret changed, old links are dead
  if (!feed || !owner || isBanned(owner, now) || decryptToken(ctx.config.auth.secret, feed.tokenCipher) !== token) {
    return null;
  }
  const active = activeOwnerOf(ctx.db, owner.id);
  const plan = ctx.db.select().from(mealPlans).where(and(eq(mealPlans.ownerType, active.ownerType), eq(mealPlans.ownerId, active.ownerId))).get();
  const household = active.ownerType === "household" ? ctx.db.select({ name: households.name }).from(households).where(eq(households.id, active.ownerId)).get() : undefined;
  const locale = mailLocale(owner.locale, readSettings(ctx).defaultLanguage);
  const text = feedTexts[locale];
  const name = household ? text.householdCalendar(household.name) : text.calendar;
  const timezone = timezoneOf(ctx, active);
  const events = [];
  if (plan) {
    const today = dateInZone(now, timezone);
    const rows = entryRowsIn(ctx.db, plan, addDays(today, -feedDaysBack), addDays(today, feedDaysAhead));
    const recipeIds = [...new Set(rows.flatMap((row) => (row.recipeId ? [row.recipeId] : [])))];
    const found = new Map<string, RecipeRow>(recipeIds.length === 0 ? [] : ctx.db.select().from(recipes).where(inArray(recipes.id, recipeIds)).all().map((row) => [row.id, row]));
    const slotNames = new Map(slotsOf(ctx.db, plan.id).map((slot) => [slot.id, feedSlotName(text, slot)]));
    const formatNumber = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format;
    const host = new URL(publicUrl(ctx)).host;
    const canRead = readerFor(ctx, { id: owner.id });
    for (const row of rows) {
      const recipe = row.recipeId ? found.get(row.recipeId) : undefined;
      if (row.recipeId && (!recipe || !canRead(recipe))) {
        continue;
      }
      const url = recipe ? `${publicUrl(ctx)}/recipe/${recipe.id}` : undefined;
      const details = [row.servings ? text.servings(formatNumber(row.servings)) : "", row.note, url ?? ""].filter(Boolean);
      // A renamed recipe changes the event too
      const stamp = new Date(Math.max(row.updatedAt.getTime(), recipe?.updatedAt.getTime() ?? 0));
      events.push({
        uid: `${row.id}@${host}`,
        stamp,
        sequence: Math.max(0, Math.floor((stamp.getTime() - row.createdAt.getTime()) / 1000)),
        date: row.date,
        summary: `${slotNames.get(row.slotId) ?? ""}: ${recipe?.title ?? row.title}`,
        description: details.join("\n") || undefined,
        url,
      });
    }
  }
  const body = buildCalendar({ name, timezone, productId: `-//${branding.name}//Meal plan//EN`, events });
  return { body, etag: `"${createHash("sha256").update(Buffer.from(body)).digest("hex").slice(0, 32)}"` };
}
