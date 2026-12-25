import { z } from "zod";
import { pageFields } from "./schemaParts";

/** What a report can name */
export const reportTargetTypes = ["recipe", "user", "collection"] as const;
export type ReportTargetType = (typeof reportTargetTypes)[number];

export const reportReasons = ["spam", "offensive", "copyright", "other"] as const;
export type ReportReason = (typeof reportReasons)[number];

export const reportStatuses = ["open", "resolved", "dismissed"] as const;
export type ReportStatus = (typeof reportStatuses)[number];

/** How a report was closed; `target_gone` is automatic (the owner deleted it or their account) */
export const reportResolutions = ["dismissed", "resolved", "made_private", "owner_suspended", "target_gone"] as const;
export type ReportResolution = (typeof reportResolutions)[number];

/** What an admin can do about the reports on something: `POST /api/v1/admin/reports/:id/<action>` */
export type ReportAction = "dismiss" | "resolve" | "make-private" | "suspend-owner";

export const maxReportNoteLength = 500;

export const createReportSchema = z.strictObject({
  targetType: z.enum(reportTargetTypes),
  targetId: z.string().min(1).max(100),
  reason: z.enum(reportReasons),
  note: z.string().trim().max(maxReportNoteLength).optional(),
});
export type CreateReportInput = z.output<typeof createReportSchema>;

/** `closed` is resolved and dismissed together, as the Resolved tab shows them */
export const reportStatusFilters = ["open", "resolved", "dismissed", "closed"] as const;
export type ReportStatusFilter = (typeof reportStatusFilters)[number];

export const reportListQuerySchema = z.object({
  status: z.enum(reportStatusFilters).default("open"),
  ...pageFields({ size: 25, max: 100 }),
});

export const reportActionSchema = z.strictObject({
  note: z.string().trim().max(maxReportNoteLength).optional(),
});
export type ReportActionInput = z.output<typeof reportActionSchema>;

export interface ReportTargetOwner {
  id: string;
  username: string;
  /** "Deleted user" once the account is gone */
  displayName: string;
}

/** Reports of one target, as one row of the admin list */
export interface AdminReportGroup {
  /** The newest report of the group: what the detail and the actions take */
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  /** The title now, or the one at the time of the report when it is gone */
  title: string;
  owner: ReportTargetOwner;
  /**
   * Whether the target still exists and is public, so "open" and the actions make sense. Open reports of a target
   * that turned private stay open with this false, until the target is public again, deleted, or an admin closes them
   */
  available: boolean;
  status: ReportStatus;
  count: number;
  reasons: ReportReason[];
  /** ISO time of the newest report */
  latestAt: string;
}

export interface AdminReportEntry {
  id: string;
  /** Null once the reporter deleted their account, and for a report from another server */
  reporter: { id: string; username: string; displayName: string } | null;
  /** The name of the server of a community it came from; null for a report from here */
  reporterServer: string | null;
  reason: ReportReason;
  note: string | null;
  status: ReportStatus;
  createdAt: string;
}

export interface AdminReportDetail extends AdminReportGroup {
  /** The reports of the same target that share the status of this one, newest first */
  reports: AdminReportEntry[];
  resolution: ReportResolution | null;
  resolutionNote: string | null;
  /** Null for open reports and automatic closes */
  resolvedBy: { id: string; displayName: string } | null;
  resolvedAt: string | null;
}

/** Answer of `POST /reports`: the reporter gets nothing about the target back */
export interface CreatedReport {
  id: string;
  createdAt: string;
}
