import type { AdminReportGroup, ReportAction } from "@risu/shared/report";
import { deletedUserId } from "@risu/shared/user";
import { profilePath } from "@/utils/profile/profilePath";

/**
 * A closed or vanished target can only be closed, but the owner of one made private can still be suspended, so
 * hiding it is no way out. The placeholder account of deleted users cannot be suspended.
 */
export function reportActions(group: Pick<AdminReportGroup, "status" | "available" | "targetType" | "owner">): ReportAction[] {
  if (group.status !== "open") return [];
  const suspendable = group.owner.id !== deletedUserId;
  if (!group.available) return group.targetType !== "user" && suspendable ? ["resolve", "dismiss", "suspend-owner"] : ["resolve", "dismiss"];
  const actions: ReportAction[] = group.targetType === "user" ? ["resolve", "dismiss"] : ["make-private", "resolve", "dismiss"];
  return suspendable ? [...actions, "suspend-owner"] : actions;
}

export function reportTargetPath(group: Pick<AdminReportGroup, "targetType" | "targetId" | "available" | "owner">): string | null {
  if (!group.available) return null;
  if (group.targetType === "recipe") return `/recipe/${encodeURIComponent(group.targetId)}`;
  if (group.targetType === "collection") return `/collections/${encodeURIComponent(group.targetId)}`;
  // A reported user is the owner of the report target
  return profilePath(group.owner);
}

/** i18n key in the admin namespace */
export function reportTargetLinkKey(targetType: AdminReportGroup["targetType"]): "reports.openRecipe" | "reports.openCollection" | "reports.openProfile" {
  if (targetType === "recipe") return "reports.openRecipe";
  return targetType === "collection" ? "reports.openCollection" : "reports.openProfile";
}
