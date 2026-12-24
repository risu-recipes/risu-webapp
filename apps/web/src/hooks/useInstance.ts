import type { PublicInstance } from "@risu/shared/instance";
import { useCallback } from "react";
import { getInstance } from "../api/instance";
import { noteServerVersion } from "../utils/serverVersion";
import { sharedRequest } from "./sharedRequest";
import { useAsync } from "./useAsync";

/** Every page load asks for it, also a visitor's, so an update is noticed after signing in on a page that was open before */
async function loadInstance(): Promise<PublicInstance> {
  const instance = await getInstance();
  noteServerVersion(instance.build);
  return instance;
}

const sharedInstance = sharedRequest<number, PublicInstance>(loadInstance);

/**
 * What the instance tells every visitor; `instance` is null while loading and when the server cannot be asked.
 * `retry` asks again for every component that shows it.
 */
export function useInstance() {
  const attempt = sharedInstance.useChanges();
  // A new function is a new load, which is not over until its answer is there
  const load = useCallback(() => sharedInstance.load(attempt), [attempt]);
  const { data, error, isLoading } = useAsync(load);
  return { instance: data ?? null, isLoading, isError: error !== undefined, retry: sharedInstance.refresh };
}
