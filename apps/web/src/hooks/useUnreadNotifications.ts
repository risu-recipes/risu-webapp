import { useAuth } from "../contexts/authContext";
import { useLive } from "../contexts/liveContext";

/** Loaded and kept by the live provider */
export function useUnreadNotifications(): number {
  const { userLoggedIn } = useAuth();
  const { unreadNotifications } = useLive();
  return userLoggedIn ? (unreadNotifications ?? 0) : 0;
}
