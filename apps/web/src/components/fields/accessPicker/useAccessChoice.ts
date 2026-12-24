import type { AreaAccess } from "@risu/shared/mcpAccess";
import type { AccessEndsChoice } from "./accessEndsSelect";
import type { AccessPreset } from "./accessPreset";
import { isAdminScope } from "@risu/shared/apiKey";
import { scopesOfAccess } from "@risu/shared/mcpAccess";
import { useState } from "react";
import { useAuth } from "@/contexts/authContext";
import { presetOf, withPreset } from "./accessPreset";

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
  // What "Custom" goes back to after a preset was tried; without an own choice yet it starts from what is on
  const [custom, setCustom] = useState(() => (presetOf(start.access) === "custom" ? start.access : null));
  // "Custom" was pressed and nothing changed yet, so the levels are still those of a preset
  const [isCustomPressed, setIsCustomPressed] = useState(false);
  const [ends, setEnds] = useState<AccessEndsChoice>(start.ends);
  const scopes = scopesOfAccess(isAdmin ? access : { ...access, admin: "off" });
  const preset = isCustomPressed ? "custom" : presetOf(access);

  const changeAccess = (next: AreaAccess) => {
    setAccess(next);
    setIsCustomPressed(false);
    if (presetOf(next) === "custom") setCustom(next);
  };
  const choosePreset = (next: AccessPreset) => {
    if (next === preset) return;
    setIsCustomPressed(next === "custom");
    setAccess(next === "custom" ? { ...(custom ?? access), admin: access.admin } : withPreset(access, next));
  };

  const endsNever = ends === 0 || (ends === "unchanged" && start.currentEnd === null);
  const adminNeedsEnd = endsNever && scopes.some(isAdminScope);
  return {
    access,
    setAccess: changeAccess,
    preset,
    choosePreset,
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
