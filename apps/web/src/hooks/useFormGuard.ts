import { useLeaveGuard } from "./useLeaveGuard";
import { useUnsavedChanges } from "./useUnsavedChanges";

/**
 * For a page that is a form: while `isDirty`, leaving it asks first, inside the app (show it with `LeaveDialog`) and
 * when the tab is closed. Call `allowLeaving` before the page leaves on its own after a save.
 */
export function useFormGuard(isDirty: boolean) {
  useUnsavedChanges(isDirty);
  return useLeaveGuard(isDirty);
}

export type FormGuard = ReturnType<typeof useFormGuard>;
