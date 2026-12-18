import type { PublicUser } from "@risu/shared/user";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { signOutOfSession } from "../api/auth";
import { isApiRequestError } from "../api/client";
import { getMe } from "../api/me";
import { isAdmin as hasAdminRole } from "../utils/permissions";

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

  const signOut = useCallback(async () => {
    await signOutOfSession();
    // A full reload drops everything the previous user had loaded
    window.location.assign("/");
  }, []);

  const value = useMemo(
    () => ({ user, userLoggedIn: user !== null, isLoading, isAdmin: hasAdminRole(user), isBanned, loadFailed, refresh, retry, signOut }),
    [user, isLoading, isBanned, loadFailed, refresh, retry, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
