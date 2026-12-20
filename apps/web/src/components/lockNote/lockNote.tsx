import type { FC, PropsWithChildren } from "react";
import { Lock } from "lucide-react";

/** The small line with a lock at the foot of an admin list that says what the admin does not see. */
export const LockNote: FC<PropsWithChildren> = ({ children }) => (
  <p className="hint flex items-center gap-2 px-1">
    <Lock className="size-4 shrink-0" aria-hidden />
    {children}
  </p>
);
