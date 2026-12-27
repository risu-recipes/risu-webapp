import type { NotificationList } from "@risu/shared/notification";
import { appendNew } from "@/utils/appendNew";

/** An entry that moved between requests shows once; totals are from the last answer */
export function mergeNotificationPages(pages: NotificationList[]): NotificationList & { hasMore: boolean } {
  const last = pages.at(-1)!;
  const items = pages.reduce<NotificationList["items"]>((all, page) => appendNew(all, page.items), []);
  // A last page that came back empty means the list shrank under the pages: nothing more to fetch
  const hasMore = last.items.length > 0 && last.page * last.pageSize < last.total && items.length < last.total;
  return { ...last, items, page: 1, hasMore };
}
