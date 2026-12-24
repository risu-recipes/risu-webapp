import { readText, writeText } from "./deviceStorage";

const reloadedAtKey = "risu.reloadedForPageCode";
const reloadPauseMs = 60_000;
const probeLimitMs = 5000;

/** A page's code could not be fetched and the server does not answer either (no connection, or it restarts) */
export class PageUnreachableError extends Error {
  override name = "PageUnreachableError";
}

export async function isServerReachable(): Promise<boolean> {
  try {
    return (await fetch("/", { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(probeLimitMs) })).ok;
  } catch {
    return false;
  }
}

/** Not again within a minute, so a file that is really missing can't cause a reload loop */
function mayReload(): boolean {
  const last = Number(readText(reloadedAtKey, "session") ?? 0);
  if (Date.now() - last < reloadPauseMs) return false;
  // Without storage nobody would know of the reload afterwards, so there is none
  return writeText(reloadedAtKey, String(Date.now()), "session");
}

/**
 * Loads the code of a page someone opened. After a release, an open tab may ask for a file of the old version that
 * is gone: then the app reloads once to get the new version. Only when the server answers, as a reload without
 * it would replace the whole app with the browser's own error page.
 */
export async function loadPageCode<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (error) {
    if (!(await isServerReachable())) throw new PageUnreachableError("The server does not answer", { cause: error });
    if (!mayReload()) throw error;
    window.location.reload();
    // Keeps the loading state until the browser has left the page
    return new Promise<T>(() => {});
  }
}
