import type { AdminOverview } from "@risu/shared/admin";
import type { AdminSettings } from "@risu/shared/instance";
import type { AppContext } from "../../context";
import { sum } from "drizzle-orm";
import { images } from "../../db/schema";
import { smtpStatus } from "../email/smtpStatus";
import { readSettings } from "../instance/settings";
import { countOpenInvites } from "../invites/invites";
import { countOpenReportTargets } from "../reports/reports";
import { appVersion } from "../version";
import { totalRecipeCount } from "./userCounts";
import { countUsers } from "./users";

export function adminOverview(ctx: AppContext): AdminOverview {
  const storage = ctx.db.select({ value: sum(images.sizeBytes) }).from(images).get()?.value;
  return {
    ...countUsers(ctx),
    openInvites: countOpenInvites(ctx.db),
    openReports: countOpenReportTargets(ctx.db),
    recipes: totalRecipeCount(ctx.db),
    storageBytes: Number(storage ?? 0),
    version: appVersion,
  };
}

export function adminSettings(ctx: AppContext): AdminSettings {
  return { ...readSettings(ctx), smtp: smtpStatus(ctx) };
}
