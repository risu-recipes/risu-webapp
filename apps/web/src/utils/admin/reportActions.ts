import type { AdminReportGroup } from "@risu/shared/report";
import type { ReportAction } from "../../api/adminReports";
import { deletedUserId } from "@risu/shared/user";
import { profilePath } from "../profile/profilePath";

/**
 * The actions an admin has on a group: closed or vanished targets leave only the plain closes, "resolve" is
 * there for a target sorted out with its owner directly, and the placeholder account that keeps recipes of
 * deleted users cannot be suspended
 */
export function reportActions(group: Pick<AdminReportGroup, "status" | "available" | "targetType" | "owner">): ReportAction[] {
  if (group.status !== "open") return [];
  if (!group.available) return ["resolve", "dismiss"];
  const actions: ReportAction[] = group.targetType === "user" ? ["resolve", "dismiss"] : ["make-private", "resolve", "dismiss"];
  return group.owner.id === deletedUserId ? actions : [...actions, "suspend-owner"];
}

/** The page of the reported recipe or collection or the profile of the reported user, when it has one in the app */
export function reportTargetPath(group: Pick<AdminReportGroup, "targetType" | "targetId" | "available" | "owner">): string | null {
  if (!group.available) return null;
  if (group.targetType === "recipe") return `/recipe/${encodeURIComponent(group.targetId)}`;
  if (group.targetType === "collection") return `/collections/${encodeURIComponent(group.targetId)}`;
  // A reported user is the owner of the report target
  return profilePath(group.owner);
}

/** The i18n key (admin namespace) of the link to the reported target */
export function reportTargetLinkKey(targetType: AdminReportGroup["targetType"]): "reports.openRecipe" | "reports.openCollection" | "reports.openProfile" {
  if (targetType === "recipe") return "reports.openRecipe";
  return targetType === "collection" ? "reports.openCollection" : "reports.openProfile";
}
