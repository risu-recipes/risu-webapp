import { clearDeviceData } from "../clearDeviceData";

let hasLeft = false;

/**
 * Ends this page once the account's session ended here (log out, account deleted) and loads the app anew, which
 * drops everything the account had loaded. The browser may keep the page it leaves in its back-forward cache and
 * show it again on "Back", loaded data and all: so the page is blanked before it goes, and `onPageRestored`
 * loads it anew when it comes back.
 */
export function leaveSignedOut(): void {
  clearDeviceData();
  hasLeft = true;
  document.body.hidden = true;
  window.location.assign("/");
}

/**
 * Watches for the browser bringing this page back from its back-forward cache. A page that was left signed out is
 * loaded anew at once; for any other `readSession` runs, because the session may have ended or changed while the
 * page was away. Returns the function that stops watching.
 */
export function onPageRestored(readSession: () => void): () => void {
  const listener = (event: PageTransitionEvent) => {
    if (!event.persisted) return;
    if (hasLeft) window.location.reload();
    else readSession();
  };
  window.addEventListener("pageshow", listener);
  return () => window.removeEventListener("pageshow", listener);
}
