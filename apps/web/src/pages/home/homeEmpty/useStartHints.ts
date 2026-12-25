import { useEffect, useState } from "react";
import { getOverview } from "@/api/admin";
import { listDiscover } from "@/api/discover";

/** What a new user without recipes can be pointed to; each hint is false until it is known to apply. */
export interface StartHints {
  /** Discover has at least one recipe for them to browse */
  hasDiscover: boolean;
  /** An admin who is the only user so far: nobody to cook with yet */
  canInviteFamily: boolean;
}

const NONE: StartHints = { hasDiscover: false, canInviteFamily: false };

/**
 * Looks up the optional ways forward for the empty home list. A failed look-up only leaves that way out,
 * the add and import buttons do not depend on it.
 */
export function useStartHints(isEnabled: boolean, isAdmin: boolean): StartHints {
  const [hints, setHints] = useState<StartHints>(NONE);
  useEffect(() => {
    if (!isEnabled) return;
    let isStale = false;
    const settle = <T>(promise: Promise<T>): Promise<T | undefined> => promise.catch(() => undefined);
    void Promise.all([settle(listDiscover({ from: "everywhere", pageSize: 1 })), isAdmin ? settle(getOverview()) : Promise.resolve(undefined)]).then(([discover, overview]) => {
      if (!isStale) setHints({ hasDiscover: (discover?.total ?? 0) > 0, canInviteFamily: overview !== undefined && overview.users <= 1 });
    });
    return () => {
      isStale = true;
    };
  }, [isEnabled, isAdmin]);
  return isEnabled ? hints : NONE;
}
