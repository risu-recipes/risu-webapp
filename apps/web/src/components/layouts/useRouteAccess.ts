import type { AccessDecision } from "@/utils/auth/accessRules";
import { useLocation } from "react-router";
import { useAuth } from "@/contexts/authContext";
import { useInstance } from "@/hooks/useInstance";
import { decideAccess } from "@/utils/auth/accessRules";

/** Assumed when the instance cannot be asked; pages show their own errors */
const unreachableInstance = { needsSetup: false, publicContent: true };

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
