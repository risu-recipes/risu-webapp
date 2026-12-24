import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useNavigationType, useSearchParams } from "react-router";
import { selectionIdOf } from "@/utils/recipeUtils/selectingState";

type ParamsUpdate = URLSearchParams | ((current: URLSearchParams) => URLSearchParams);

/**
 * The part of the address the filter is kept in; writing it replaces the history entry. Selecting recipes has an entry of
 * its own, so a filter changed there would be gone with it: it is taken over into the entry that ending it leads back to.
 * A link leaves the selection too, but has an address of its own.
 */
export function useFilterAddress(): [URLSearchParams, (next: ParamsUpdate) => void] {
  const { search, state } = useLocation();
  const navigate = useNavigate();
  const isBack = useNavigationType() === "POP";
  const [searchParams, setSearchParams] = useSearchParams();
  const isSelecting = selectionIdOf(state) !== undefined;
  /** The address while selecting, until the entry after it has the same */
  const [kept, setKept] = useState<string | null>(null);
  const isTakenOver = !isSelecting && isBack && kept !== search;
  const nextKept = isSelecting ? search : isTakenOver ? kept : null;
  if (kept !== nextKept) setKept(nextKept);
  const missing = isTakenOver ? kept : null;

  useEffect(() => {
    if (missing !== null) void navigate({ search: missing }, { replace: true });
  }, [missing, navigate]);

  // The kept filter counts from the first moment on, so the list does not change and change back
  const params = useMemo(() => (missing === null ? searchParams : new URLSearchParams(missing)), [missing, searchParams]);
  return [params, (next) => setSearchParams(next, { replace: true, state: state as unknown })];
}
