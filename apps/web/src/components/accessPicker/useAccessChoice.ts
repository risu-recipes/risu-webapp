import type { AreaAccess } from "@risu/shared/mcpAccess";
import type { AccessEndsChoice } from "./accessEndsSelect";
import { isAdminScope } from "@risu/shared/apiKey";
import { scopesOfAccess } from "@risu/shared/mcpAccess";
import { useState } from "react";
import { useAuth } from "../../contexts/authContext";

export interface AccessChoiceStart {
  access: AreaAccess;
  ends: AccessEndsChoice;
  /** The end a connection has now (null for never), for "As before" */
  currentEnd?: string | null;
}

/**
 * What someone picks for a connected AI or a key: access per area and when it ends. The scopes never hold admin
 * scopes for someone who is not an admin, and admin scopes need an end, as the API requires.
 */
export function useAccessChoice(start: AccessChoiceStart) {
  const { isAdmin } = useAuth();
  const [access, setAccess] = useState(start.access);
  const [ends, setEnds] = useState<AccessEndsChoice>(start.ends);
  const scopes = scopesOfAccess(isAdmin ? access : { ...access, admin: "off" });
  const endsNever = ends === 0 || (ends === "unchanged" && start.currentEnd === null);
  const adminNeedsEnd = endsNever && scopes.some(isAdminScope);
  return {
    access,
    setAccess,
    ends,
    setEnds,
    currentEnd: start.currentEnd,
    /** The days picked, or undefined to keep the current end */
    days: ends === "unchanged" ? undefined : ends,
    scopes,
    adminNeedsEnd,
    isEmpty: scopes.length === 0,
    /** Nothing stops saving the choice */
    isValid: scopes.length > 0 && !adminNeedsEnd,
  };
}

export type AccessChoice = ReturnType<typeof useAccessChoice>;
