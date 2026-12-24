import type { AdminReportGroup } from "@risu/shared/report";
import { ownerName } from "@/utils/ownerName";

/** The name of whoever owns the reported target, translated once their account is gone */
export function reportOwnerName(group: Pick<AdminReportGroup, "owner">): string {
  return ownerName(group.owner.id, group.owner.displayName);
}

/**
 * The title of the reported target. A reported user is their own owner, so the server's English "Deleted user"
 * title of a deleted account is translated like the owner's name.
 */
export function reportTitle(group: Pick<AdminReportGroup, "targetType" | "title" | "owner">): string {
  return group.targetType === "user" ? ownerName(group.owner.id, group.title) : group.title;
}
