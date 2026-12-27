import { useLeaveGuard } from "./useLeaveGuard";
import { useUnsavedChanges } from "./useUnsavedChanges";

/** While `isDirty`, leaving asks first (`LeaveDialog`, tab close). Call `allowLeaving` after a save. */
export function useFormGuard(isDirty: boolean) {
  useUnsavedChanges(isDirty);
  return useLeaveGuard(isDirty);
}

export type FormGuard = ReturnType<typeof useFormGuard>;
