import type { PublicInstance } from "@risu/shared/instance";
import { getInstance } from "../api/instance";
import { useAsync } from "./useAsync";

let shared: Promise<PublicInstance> | null = null;

function sharedInstance(): Promise<PublicInstance> {
  if (!shared) {
    const promise = getInstance().catch((error) => {
      if (shared === promise) shared = null;
      throw error;
    });
    shared = promise;
  }
  return shared;
}

/** What the instance tells every visitor; `instance` is null while loading and when the server cannot be asked */
export function useInstance() {
  const { data, error, isLoading } = useAsync(sharedInstance);
  return { instance: data ?? null, isLoading, isError: error !== undefined };
}
