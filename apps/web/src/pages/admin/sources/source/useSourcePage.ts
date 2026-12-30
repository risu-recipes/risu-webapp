import { useCallback, useEffect } from "react";
import { getAdminSource } from "@/api/sources";
import { useAsync } from "@/hooks/useAsync";

const askAgainMs = 2000;

/** Asks again while the server reads the source */
export function useSourcePage(key: string) {
  const load = useCallback(() => getAdminSource(key), [key]);
  const { data: source, error, retry, reload } = useAsync(load);
  useEffect(() => {
    if (!source?.isUpdating) return;
    const timer = setTimeout(reload, askAgainMs);
    return () => clearTimeout(timer);
  }, [source, reload]);
  return { source, error, retry, reload };
}
