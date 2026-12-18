import type { NotificationList } from "@risu/shared/notification";
import { appendRecipes } from "../profile/appendRecipes";

/**
 * The pages loaded so far as one list (newest first). An entry that moved to a later page between the requests is
 * shown once; the total and unread count are the ones of the last answer.
 */
export function mergeNotificationPages(pages: NotificationList[]): NotificationList & { hasMore: boolean } {
  const last = pages.at(-1)!;
  const items = pages.reduce<NotificationList["items"]>((all, page) => appendRecipes(all, page.items), []);
  // A last page that came back empty means the list shrank under the pages: nothing more to fetch
  const hasMore = last.items.length > 0 && last.page * last.pageSize < last.total && items.length < last.total;
  return { ...last, items, page: 1, hasMore };
}
