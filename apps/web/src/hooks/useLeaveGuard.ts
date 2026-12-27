import { useRef } from "react";
import { useBlocker } from "react-router";

/** Holds in-app navigation while `isDirty`; `allowLeaving` lets the post-save navigation through */
export function useLeaveGuard(isDirty: boolean) {
  const allowedRef = useRef(false);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => isDirty && !allowedRef.current && currentLocation.pathname !== nextLocation.pathname);
  return {
    isAsking: blocker.state === "blocked",
    stay: () => blocker.reset?.(),
    leave: () => blocker.proceed?.(),
    allowLeaving: () => {
      allowedRef.current = true;
    },
  };
}
