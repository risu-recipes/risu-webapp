import type { Notification, NotificationList } from "@risu/shared/notification";
import { describe, expect, it } from "vitest";
import { mergeNotificationPages } from "./notificationPages";

const entry = (id: string) => ({ id }) as Notification;
const page = (number: number, ids: string[], total: number, unread = 0): NotificationList => ({ items: ids.map(entry), total, page: number, pageSize: 2, unread });

describe("mergeNotificationPages", () => {
  it("joins the pages in order and takes the counts of the last one", () => {
    const merged = mergeNotificationPages([page(1, ["a", "b"], 5, 3), page(2, ["c", "d"], 5, 2)]);
    expect(merged.items.map((item) => item.id)).toEqual(["a", "b", "c", "d"]);
    expect(merged).toMatchObject({ total: 5, unread: 2, hasMore: true });
  });

  it("shows an entry that moved to the next page once", () => {
    const merged = mergeNotificationPages([page(1, ["a", "b"], 5), page(2, ["b", "c"], 5)]);
    expect(merged.items.map((item) => item.id)).toEqual(["a", "b", "c"]);
  });

  it("has no more after the last page, or when a later page came back empty", () => {
    expect(mergeNotificationPages([page(1, ["a", "b"], 3), page(2, ["c"], 3)]).hasMore).toBe(false);
    expect(mergeNotificationPages([page(1, ["a", "b"], 4), page(2, [], 4)]).hasMore).toBe(false);
    expect(mergeNotificationPages([page(1, ["a", "b"], 2)]).hasMore).toBe(false);
  });
});
