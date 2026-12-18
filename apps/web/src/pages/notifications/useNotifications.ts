import type { Notification } from "@risu/shared/notification";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { isApiRequestError } from "../../api/client";
import { acceptInvite, declineInvite } from "../../api/household";
import {
  deleteNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../../api/notifications";
import { getRecipe, updateRecipe } from "../../api/recipes";
import { useAuth } from "../../contexts/authContext";
import { useLive } from "../../contexts/liveContext";
import { useAsync } from "../../hooks/useAsync";
import { useToastAction } from "../../hooks/useToastAction";
import { householdErrorMessage } from "../../utils/household/householdErrorMessage";
import { mergeNotificationPages } from "../../utils/notifications/notificationPages";
import { toRecipeInput } from "../../utils/recipeUtils/recipeInput";

export const PAGE_SIZE = 25;

/** The first `count` pages, merged; reloading them all keeps what is shown in step after a change */
async function loadPages(count: number) {
  const pages = await Promise.all(Array.from({ length: count }, (_, index) => listNotifications({ page: index + 1, pageSize: PAGE_SIZE })));
  return mergeNotificationPages(pages);
}

/** The notifications of the signed-in user, newest first, with what the rows can do. */
export function useNotifications() {
  const { t } = useTranslation("notifications");
  const { refresh } = useAuth();
  const { notifications: liveVersion } = useLive();
  const [pages, setPages] = useState(1);
  // Read by a load that keeps its identity, so the shown list stays on screen until the next page arrives
  const pagesRef = useRef(1);
  const [version, setVersion] = useState(0);
  const general = useToastAction();
  // Invite answers fail with household codes (already in a household, invite gone) that have their own messages
  const household = useToastAction(householdErrorMessage);
  const load = useCallback(() => loadPages(pagesRef.current), []);
  // Every part only grows, so the sum changes whenever one of them does
  const { data, error, retry } = useAsync(load, liveVersion + version + pages);
  const reload = () => setVersion((count) => count + 1);

  /** Runs the action and loads the list again when it worked */
  const act = async (action: () => Promise<unknown>, success?: string, run = general.run): Promise<boolean> => {
    const done = await run(action, { success, failure: t("actionFailed") });
    if (done) reload();
    return done;
  };

  return {
    items: data?.items,
    unread: data?.unread ?? 0,
    error,
    retry,
    isPending: general.isPending || household.isPending,
    hasMore: data?.hasMore ?? false,
    showMore: () => {
      pagesRef.current += 1;
      setPages(pagesRef.current);
    },
    markRead: (id: string) => act(() => markNotificationRead(id)),
    markAllRead: () => act(markAllNotificationsRead),
    remove: (id: string) => act(() => deleteNotification(id)),
    /** Makes the recipe public as its owner, then drops the request */
    makePublic: (notification: Extract<Notification, { kind: "public_request" }>) =>
      act(async () => {
        const recipe = await getRecipe(notification.data.recipeId);
        await updateRecipe(recipe.id, { ...toRecipeInput(recipe), visibility: "public" });
        await deleteNotification(notification.id);
      }, t("madePublic", { title: notification.data.title })),
    accept: (notification: Extract<Notification, { kind: "household_invite" }>) =>
      act(async () => {
        await acceptInvite(notification.data.inviteId);
        // The household changes what the shopping list and the plan show
        await refresh();
        // Joined either way; a notification that stays can still be deleted by hand
        await deleteNotification(notification.id).catch(console.error);
      }, t("joined", { household: notification.data.householdName }), household.run),
    decline: (notification: Extract<Notification, { kind: "household_invite" }>) =>
      act(async () => {
        try {
          await declineInvite(notification.data.inviteId);
        } catch (declineError) {
          // A 404 means the invite is gone (withdrawn, expired or answered elsewhere): nothing left to decline
          if (!(isApiRequestError(declineError) && declineError.status === 404)) throw declineError;
        }
        await deleteNotification(notification.id);
      }, undefined, household.run),
  };
}
