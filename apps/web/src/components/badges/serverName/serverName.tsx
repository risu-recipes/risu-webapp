import type { CommunityServer } from "@risu/shared/community";
import type { FC } from "react";
import { isSourceKey } from "@risu/shared/source";
import { BookOpen, Waypoints } from "lucide-react";

/** Where a recipe from elsewhere is: a recipe source or a server of a community */
export const ServerName: FC<{ server: CommunityServer }> = ({ server }) => {
  const Icon = isSourceKey(server.key) ? BookOpen : Waypoints;
  return (
    <span className="inline-flex min-w-0 items-center gap-1">
      <Icon className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate">{server.name}</span>
    </span>
  );
};
