import type { PublicUser } from "@risu/shared/user";
import { toast } from "@heroui/react";
import { isAdmin as hasAdminRole } from "@risu/shared/user";
import { LogIn } from "lucide-react";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { signOutOfSession } from "../api/auth";
import { isApiRequestError, onSessionRejected } from "../api/client";
import { getMe } from "../api/me";
import { i18n } from "../i18n/i18n";
import { loginPath } from "../utils/auth/accessRules";
import { leaveSignedOut, onPageRestored } from "../utils/auth/leaveSignedOut";
import { takeOverDevice } from "../utils/clearDeviceData";
import { toastAction } from "../utils/toastAction";

interface AuthContextObject {
  user: PublicUser | null;
  userLoggedIn: boolean;
  isLoading: boolean;
  isAdmin: boolean;
  isBanned: boolean;
  /** No connection or server error, so sign-in state is unknown */
  loadFailed: boolean;
  /** null when signed out */
  refresh: () => Promise<PublicUser | null>;
  retry: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextObject>({
  user: null,
  userLoggedIn: false,
  isLoading: true,
  isAdmin: false,
  isBanned: false,
  loadFailed: false,
  refresh: async () => null,
  retry: async () => {},
  signOut: async () => {},
});

export function useAuth() {
  return use(AuthContext);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [isBanned, setIsBanned] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const userRef = useRef<PublicUser | null>(null);
  const hasEndedRef = useRef(false);

  const keepUser = useCallback((next: PublicUser | null) => {
    // Keep the object for the same account, so a recheck does not rerender consumers
    if (next && userRef.current && JSON.stringify(next) === JSON.stringify(userRef.current)) return;
    if (!next && userRef.current) hasEndedRef.current = true;
    // Before anything reads what the device holds
    if (next) takeOverDevice(next.id);
    userRef.current = next;
    setUser(next);
  }, []);

  // Reads can overtake: drop answers older than the latest one received
  const startedReadsRef = useRef(0);
  const shownReadRef = useRef(0);
  const isOvertaken = useCallback((read: number) => {
    if (read < shownReadRef.current) return true;
    shownReadRef.current = read;
    return false;
  }, []);

  const refresh = useCallback(async () => {
    const read = ++startedReadsRef.current;
    try {
      const next = await getMe();
      if (isOvertaken(read)) return userRef.current;
      if (next && userRef.current && next.id !== userRef.current.id) {
        // Another tab signed in as someone else: drop everything loaded
        window.location.reload();
        return userRef.current;
      }
      if (next && hasEndedRef.current) {
        // Loaded data may belong to someone else, or predate a restored backup
        window.location.reload();
        return next;
      }
      keepUser(next);
      setIsBanned(false);
      setLoadFailed(false);
    } catch (error) {
      console.error(error);
      if (isOvertaken(read)) return userRef.current;
      // Only a banned account gets a 403 from /me
      if (isApiRequestError(error) && error.status === 403) {
        keepUser(null);
        setIsBanned(true);
        setLoadFailed(false);
      } else {
        // Keep the last answer: a hiccup must not hide a user's recipes
        setLoadFailed(true);
      }
    }
    setIsLoading(false);
    return userRef.current;
  }, [keepUser, isOvertaken]);

  const retry = useCallback(async () => {
    setIsLoading(true);
    await refresh();
  }, [refresh]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // A refused request may mean the session ended elsewhere, so read it again
  const recheckingRef = useRef(false);
  useEffect(() => onSessionRejected(() => {
    if (!userRef.current || recheckingRef.current) return;
    recheckingRef.current = true;
    void refresh().then((next) => {
      // With public content a visitor stays on the page, so say what happened
      if (next || userRef.current) return;
      toast.danger(i18n.t("auth:errors.sessionEnded"), {
        actionProps: toastAction(LogIn, i18n.t("common:actions.logIn"), () => window.location.assign(loginPath(`${window.location.pathname}${window.location.search}`))),
      });
    }).finally(() => {
      recheckingRef.current = false;
    });
  }), [refresh]);

  const signOut = useCallback(async () => {
    await signOutOfSession();
    leaveSignedOut();
  }, []);

  // The bfcache can restore this page with stale data
  useEffect(() => onPageRestored(() => void refresh()), [refresh]);

  const value = useMemo(
    () => ({ user, userLoggedIn: user !== null, isLoading, isAdmin: hasAdminRole(user), isBanned, loadFailed, refresh, retry, signOut }),
    [user, isLoading, isBanned, loadFailed, refresh, retry, signOut]
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}
