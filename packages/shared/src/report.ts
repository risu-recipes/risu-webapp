import { z } from "zod";
import { pageFields } from "./schemaParts";

export const reportTargetTypes = ["recipe", "user", "collection"] as const;
export type ReportTargetType = (typeof reportTargetTypes)[number];

export const reportReasons = ["spam", "offensive", "copyright", "other"] as const;
export type ReportReason = (typeof reportReasons)[number];

export const reportStatuses = ["open", "resolved", "dismissed"] as const;
export type ReportStatus = (typeof reportStatuses)[number];

/** `target_gone` is automatic (target or account deleted) */
export const reportResolutions = ["dismissed", "resolved", "made_private", "owner_suspended", "target_gone"] as const;
export type ReportResolution = (typeof reportResolutions)[number];

/** `POST /api/v1/admin/reports/:id/<action>` */
export type ReportAction = "dismiss" | "resolve" | "make-private" | "suspend-owner";

export const maxReportNoteLength = 500;

export const createReportSchema = z.strictObject({
  targetType: z.enum(reportTargetTypes),
  targetId: z.string().min(1).max(100),
  reason: z.enum(reportReasons),
  note: z.string().trim().max(maxReportNoteLength).optional(),
});
export type CreateReportInput = z.output<typeof createReportSchema>;

/** `closed` = resolved + dismissed */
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
  /** "Deleted user" without account */
  displayName: string;
}

/** One per target in the admin list */
export interface AdminReportGroup {
  /** The newest report of the group, which the detail page and the actions use */
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  /** Current, or as reported if gone */
  title: string;
  owner: ReportTargetOwner;
  /**
   * Whether the target still exists and is public. Open reports of a target that turned private stay open with
   * false.
   */
  available: boolean;
  status: ReportStatus;
  count: number;
  reasons: ReportReason[];
  /** ISO */
  latestAt: string;
}

export interface AdminReportEntry {
  id: string;
  /** Null if account deleted or from another server */
  reporter: { id: string; username: string; displayName: string } | null;
  /** Community server it came from; null if local */
  reporterServer: string | null;
  reason: ReportReason;
  note: string | null;
  status: ReportStatus;
  createdAt: string;
}

export interface AdminReportDetail extends AdminReportGroup {
  /** Same target and status, newest first */
  reports: AdminReportEntry[];
  resolution: ReportResolution | null;
  resolutionNote: string | null;
  /** Null if open or auto-closed */
  resolvedBy: { id: string; displayName: string } | null;
  resolvedAt: string | null;
}

/** Reveals nothing about the target */
export interface CreatedReport {
  id: string;
  createdAt: string;
}
