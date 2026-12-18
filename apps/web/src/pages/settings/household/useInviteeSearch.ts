import type { HouseholdInvitee } from "@risu/shared/household";
import { inviteeSearchTerm, minInviteeSearchLength } from "@risu/shared/household";
import { useEffect, useState } from "react";
import { searchInvitees } from "../../../api/household";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";

export type InviteeSearchState = "idle" | "searching" | "found" | "empty" | "failed";

interface Answer {
  term: string;
  results: HouseholdInvitee[];
  failed: boolean;
}

/**
 * Searches people to invite as the person types (debounced), from 2 characters on. While a new search runs, the
 * last results stay so the list does not flicker.
 */
export function useInviteeSearch(typed: string) {
  const cleaned = inviteeSearchTerm(typed);
  const term = cleaned.length >= minInviteeSearchLength ? cleaned : "";
  const settled = useDebouncedValue(term, 300);
  const [answer, setAnswer] = useState<Answer | null>(null);

  useEffect(() => {
    if (!settled) return;
    const controller = new AbortController();
    searchInvitees(settled, controller.signal).then(
      (results) => setAnswer({ term: settled, results, failed: false }),
      (error: unknown) => {
        if (controller.signal.aborted) return;
        console.error(error);
        setAnswer({ term: settled, results: [], failed: true });
      }
    );
    return () => controller.abort();
  }, [settled]);

  if (!term) return { state: "idle" as InviteeSearchState, results: [] };
  const isCurrent = answer?.term === term;
  const state: InviteeSearchState = !isCurrent ? "searching" : answer.failed ? "failed" : answer.results.length > 0 ? "found" : "empty";
  return { state, results: answer?.results ?? [] };
}
