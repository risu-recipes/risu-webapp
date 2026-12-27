import type { ComponentType } from "react";
import { lazy } from "react";
import { loadPageCode } from "./loadPageCode";

type PageLoader = () => Promise<unknown>;

const pageLoaders: PageLoader[] = [];

export const lazyPage = <Name extends string>(
  load: () => Promise<Record<Name, ComponentType>>,
  name: Name
) => {
  pageLoaders.push(load);
  return lazy(async () => ({ default: (await loadPageCode(load))[name] }));
};

/** One at a time so the open page is not held up; a failed page reloads with its error when opened */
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

export function preloadPagesWhenIdle(preload: () => Promise<void> = preloadPages): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(() => void preload(), { timeout: preloadDelayMs * 2 });
    return () => window.cancelIdleCallback(handle);
  }
  // Safari has no requestIdleCallback
  const handle = window.setTimeout(() => void preload(), preloadDelayMs);
  return () => window.clearTimeout(handle);
}
