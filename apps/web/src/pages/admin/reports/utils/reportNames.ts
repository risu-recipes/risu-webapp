import type { AdminReportGroup } from "@risu/shared/report";
import { ownerName } from "@/utils/ownerName";

/** The owner's name, translated once their account is gone */
export function reportOwnerName(group: Pick<AdminReportGroup, "owner">): string {
  return ownerName(group.owner.id, group.owner.displayName);
}

/** A reported user owns the target: translate the server's English "Deleted user" title like the owner name */
export function reportTitle(group: Pick<AdminReportGroup, "targetType" | "title" | "owner">): string {
  return group.targetType === "user" ? ownerName(group.owner.id, group.title) : group.title;
}
