import type { ComponentType } from "react";
import { lazy } from "react";
import { loadPageCode } from "./loadPageCode";

type PageLoader = () => Promise<unknown>;

const pageLoaders: PageLoader[] = [];

/** Loads a named page export in its own chunk, on first visit (or earlier, see `preloadPages`). */
export const lazyPage = <Name extends string>(
  load: () => Promise<Record<Name, ComponentType>>,
  name: Name
) => {
  pageLoaders.push(load);
  return lazy(async () => ({ default: (await loadPageCode(load))[name] }));
};

/**
 * Fetches the code of every page one after the other, so a later visit does not wait for it.
 * One at a time, so it never holds up what the open page itself still loads. A failed page
 * is skipped: it loads again, with its error shown, when someone opens it.
 */
export async function preloadPages(loaders: readonly PageLoader[] = pageLoaders): Promise<void> {
  for (const load of loaders) {
    try {
      await load();
    } catch {
      // Left to the visit itself (see `loadPageCode`): the open page must not notice it
    }
  }
}

const preloadDelayMs = 2000;

/** Starts `preloadPages` once the browser is idle after the first page; returns a cancel. */
export function preloadPagesWhenIdle(preload: () => Promise<void> = preloadPages): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(() => void preload(), { timeout: preloadDelayMs * 2 });
    return () => window.cancelIdleCallback(handle);
  }
  // Safari has no requestIdleCallback
  const handle = window.setTimeout(() => void preload(), preloadDelayMs);
  return () => window.clearTimeout(handle);
}
