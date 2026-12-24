import { useRef } from "react";
import { useBlocker } from "react-router";

/**
 * Holds navigation inside the app (links, the top navigation, the back gesture) while `isDirty`, so the page can
 * ask first. `allowLeaving` lets the navigation after a successful save through.
 */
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
