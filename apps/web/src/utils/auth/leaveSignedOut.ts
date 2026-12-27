import { clearDeviceData } from "../clearDeviceData";

let hasLeft = false;

/**
 * Reloads the app to drop the account's data. The page is blanked first, as the back-forward cache may show it
 * again.
 */
export function leaveSignedOut(): void {
  clearDeviceData();
  hasLeft = true;
  document.body.hidden = true;
  window.location.assign("/");
}

/** After a back-forward restore: reloads a signed-out page, else reads the session. Returns a stop function */
export function onPageRestored(readSession: () => void): () => void {
  const listener = (event: PageTransitionEvent) => {
    if (!event.persisted) return;
    if (hasLeft) window.location.reload();
    else readSession();
  };
  window.addEventListener("pageshow", listener);
  return () => window.removeEventListener("pageshow", listener);
}
