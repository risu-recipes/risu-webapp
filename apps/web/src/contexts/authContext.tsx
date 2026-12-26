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
  /** The server refuses the session because the account is banned */
  isBanned: boolean;
  /** The session could not be read (no connection, a server error), so it is unknown whether anyone is signed in */
  loadFailed: boolean;
  /** Loads the user again, after a sign-in or a change of the account; null when nobody is signed in */
  refresh: () => Promise<PublicUser | null>;
  /** Reads the session again after it failed, showing the loading state meanwhile */
  retry: () => Promise<void>;
  /** Ends the session and reloads the app at the start page */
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
  /** Somebody was signed in here and is not any more */
  const hasEndedRef = useRef(false);

  const keepUser = useCallback((next: PublicUser | null) => {
    // The same account read again keeps its object, so a recheck does not re-render every consumer
    if (next && userRef.current && JSON.stringify(next) === JSON.stringify(userRef.current)) return;
    if (!next && userRef.current) hasEndedRef.current = true;
    // Before anything reads what the device holds
    if (next) takeOverDevice(next.id);
    userRef.current = next;
    setUser(next);
  }, []);

  // Reads can overtake each other: an answer is dropped once the one of a later read is in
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
        // Another tab signed in as someone else: nothing loaded for the first account may stay on screen
        window.location.reload();
        return userRef.current;
      }
      if (next && hasEndedRef.current) {
        // What was loaded in the session before may belong to someone else, or to the state before a backup was restored
        window.location.reload();
        return next;
      }
      keepUser(next);
      setIsBanned(false);
      setLoadFailed(false);
    } catch (error) {
      console.error(error);
      if (isOvertaken(read)) return userRef.current;
      // A banned account is told so by a 403; no other answer of /me is
      if (isApiRequestError(error) && error.status === 403) {
        keepUser(null);
        setIsBanned(true);
        setLoadFailed(false);
      } else {
        // Turning a signed-in user into a visitor over a hiccup would hide their recipes, so the last answer stays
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

  // A signed-in user whose request is refused may have lost the session elsewhere: reading it again turns them into
  // a visitor (the route then sends them to the login, keeping the page) or shows the banned notice
  const recheckingRef = useRef(false);
  useEffect(() => onSessionRejected(() => {
    if (!userRef.current || recheckingRef.current) return;
    recheckingRef.current = true;
    void refresh().then((next) => {
      // With public content on, the route guard lets a visitor stay on the page, so say what happened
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

  // "Back" can bring this page out of the browser's cache as it was left, with all that was loaded then
  useEffect(() => onPageRestored(() => void refresh()), [refresh]);

  const value = useMemo(
    () => ({ user, userLoggedIn: user !== null, isLoading, isAdmin: hasAdminRole(user), isBanned, loadFailed, refresh, retry, signOut }),
    [user, isLoading, isBanned, loadFailed, refresh, retry, signOut]
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}
