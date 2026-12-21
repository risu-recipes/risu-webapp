import type { PublicUser } from "@risu/shared/user";
import { toast } from "@heroui/react";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { signOutOfSession } from "../api/auth";
import { isApiRequestError, onSessionRejected } from "../api/client";
import { getMe } from "../api/me";
import { i18n } from "../i18n/i18n";
import { loginPath } from "../utils/auth/accessRules";
import { clearCookTimers } from "../utils/cookTimers/timerStorage";
import { isAdmin as hasAdminRole } from "../utils/permissions";
import { clearRecipeBackups } from "../utils/recipeUtils/recoverRecipeUtil";
import { clearStepProgress } from "../utils/recipeUtils/storeStepProgression";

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
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [isBanned, setIsBanned] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const userRef = useRef<PublicUser | null>(null);

  const keepUser = useCallback((next: PublicUser | null) => {
    // The same account read again keeps its object, so a recheck does not re-render every consumer
    if (next && userRef.current && JSON.stringify(next) === JSON.stringify(userRef.current)) return;
    userRef.current = next;
    setUser(next);
  }, []);

  const refresh = useCallback(async () => {
    try {
      keepUser(await getMe());
      setIsBanned(false);
      setLoadFailed(false);
    } catch (error) {
      console.error(error);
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
  }, [keepUser]);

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
        actionProps: {
          children: i18n.t("common:actions.logIn"),
          variant: "ghost",
          onPress: () => window.location.assign(loginPath(`${window.location.pathname}${window.location.search}`)),
        },
      });
    }).finally(() => {
      recheckingRef.current = false;
    });
  }), [refresh]);

  const signOut = useCallback(async () => {
    await signOutOfSession();
    // Drafts, step progress and timers of this account must not be offered to the next one on the device
    clearRecipeBackups();
    clearStepProgress();
    clearCookTimers();
    // A full reload drops everything the previous user had loaded
    window.location.assign("/");
  }, []);

  const value = useMemo(
    () => ({ user, userLoggedIn: user !== null, isLoading, isAdmin: hasAdminRole(user), isBanned, loadFailed, refresh, retry, signOut }),
    [user, isLoading, isBanned, loadFailed, refresh, retry, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
