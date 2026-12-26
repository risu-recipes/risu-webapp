import type { FC } from "react";
import type { FormGuard } from "@/hooks/useFormGuard";
import { DiscardDialog } from "./discardDialog";

/** The question of `useFormGuard`, when a form page with unsaved changes is about to be left */
export const LeaveDialog: FC<{ guard: FormGuard }> = ({ guard }) => (
  <DiscardDialog what="form" isOpen={guard.isAsking} onOpenChange={(isOpen) => !isOpen && guard.stay()} onDiscard={guard.leave} />
);
