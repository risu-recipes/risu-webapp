import type { Context } from "hono";
import type { AppContext } from "../context";
import { notFoundHandler } from "../lib/http/errors";
import { etagMatches } from "../lib/http/etag";
import { pathParam } from "../lib/http/pathParam";
import { renderCalendarFeed } from "../lib/mealPlan/calendarFeed";

/** The token is the credential: unknown, renewed and switched-off tokens all look the same (404) */
export function getCalendar(ctx: AppContext) {
  return (c: Context) => {
    const file = pathParam(c, "file");
    const feed = file.endsWith(".ics") ? renderCalendarFeed(ctx, file.slice(0, -4)) : null;
    if (!feed) {
      return notFoundHandler(c);
    }
    c.header("ETag", feed.etag);
    // Calendar apps poll on their own schedule; a short max-age keeps them from hammering the server
    c.header("Cache-Control", "private, max-age=300");
    if (etagMatches(c.req.header("if-none-match"), feed.etag)) {
      return c.body(null, 304);
    }
    c.header("Content-Type", "text/calendar; charset=utf-8");
    return c.body(feed.body);
  };
}
