import type { AccessDecision } from "@/utils/auth/accessRules";
import { useLocation } from "react-router";
import { useAuth } from "@/contexts/authContext";
import { useInstance } from "@/hooks/useInstance";
import { decideAccess } from "@/utils/auth/accessRules";

/** What an instance we could not ask looks like: the pages show their own errors then */
const unreachableInstance = { needsSetup: false, publicContent: true };

/** Whether the current page may open for whoever is looking at it (visitor, user, banned account) */
export function useRouteAccess(): AccessDecision {
  const { pathname, search } = useLocation();
  const { user, isLoading: isAuthLoading, isBanned, loadFailed } = useAuth();
  const { instance, isLoading: isInstanceLoading } = useInstance();
  return decideAccess({
    pathname,
    fullPath: `${pathname}${search}`,
    returnTo: new URLSearchParams(search).get("returnTo"),
    isAuthLoading,
    user,
    isBanned,
    loadFailed,
    instance: instance ?? (isInstanceLoading ? null : unreachableInstance),
  });
}
