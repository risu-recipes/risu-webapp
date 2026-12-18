import type { UsernameError } from "../utils/usernameInput";
import { normalizeUsername } from "@risu/shared/username";
import { useEffect, useState } from "react";
import { checkUsername } from "../api/profile";
import { isWorthChecking, usernameFormError } from "../utils/usernameInput";
import { useDebouncedValue } from "./useDebouncedValue";

interface UsernameInputOptions {
  /** The saved username (profile settings): it needs no check */
  own?: string;
  /** Shown until the person types their own (sign-up: made from the name) */
  suggestion?: string;
}

/**
 * A username field's state with a live "taken" check (debounced). Format errors show once `validate` ran
 * (on submit); a taken name shows as soon as the server says so.
 */
export function useUsernameInput({ own, suggestion = "" }: UsernameInputOptions = {}) {
  const [typed, setTyped] = useState<string | null>(own ?? null);
  const [showErrors, setShowErrors] = useState(false);
  const [taken, setTaken] = useState<string | null>(null);
  const value = typed ?? suggestion;
  const username = normalizeUsername(value);
  const settled = useDebouncedValue(username, 400);

  useEffect(() => {
    if (!isWorthChecking(settled, own)) return;
    const controller = new AbortController();
    checkUsername(settled, controller.signal).then(
      (answer) => setTaken(answer.reason === "taken" ? answer.username : null),
      // The server checks again on save; a failed check only means no early warning
      () => {}
    );
    return () => controller.abort();
  }, [settled, own]);

  const isTaken = taken !== null && taken === username;
  const formError = usernameFormError(value);
  const error: UsernameError = showErrors && formError ? formError : isTaken ? "taken" : "";

  return {
    value,
    username,
    error,
    setValue: setTyped,
    /** Shows format errors from now on; true when the name may be sent */
    validate(): boolean {
      setShowErrors(true);
      return formError === "" && !isTaken;
    },
  };
}

export type UsernameInput = ReturnType<typeof useUsernameInput>;
