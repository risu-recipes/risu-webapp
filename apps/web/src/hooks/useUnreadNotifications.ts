import { useCallback } from "react";
import { getUnreadCount } from "../api/notifications";
import { useAuth } from "../contexts/authContext";
import { useLive } from "../contexts/liveContext";
import { useAsync } from "./useAsync";

/** How many notifications of the signed-in user are unread: loaded, then kept by the live channel, and loaded again after a reconnect. */
export function useUnreadNotifications(): number {
  const { userLoggedIn } = useAuth();
  const { unreadNotifications, notifications } = useLive();
  const load = useCallback(() => (userLoggedIn ? getUnreadCount() : Promise.resolve(0)), [userLoggedIn]);
  // The counter also goes up on every reconnect, when the live count is reset
  const { data } = useAsync(load, notifications);
  if (!userLoggedIn) return 0;
  return unreadNotifications ?? data ?? 0;
}
