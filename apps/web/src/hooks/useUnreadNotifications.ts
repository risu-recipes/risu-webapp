import { useAuth } from "../contexts/authContext";
import { useLive } from "../contexts/liveContext";

/** How many notifications of the signed-in user are unread; the live provider loads and keeps the count. */
export function useUnreadNotifications(): number {
  const { userLoggedIn } = useAuth();
  const { unreadNotifications } = useLive();
  return userLoggedIn ? (unreadNotifications ?? 0) : 0;
}
