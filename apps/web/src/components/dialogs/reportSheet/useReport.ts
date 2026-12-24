import type { ReportReason, ReportTargetType } from "@risu/shared/report";
import { useTranslation } from "react-i18next";
import { isApiRequestError } from "@/api/client";
import { createReport } from "@/api/reports";
import { useToastAction } from "@/hooks/useToastAction";
import { apiErrorMessage } from "@/utils/apiErrorMessage";

/** Sends a report about a recipe or a collection; resolves with whether it went through. The failure is told in a toast. */
export function useReport(targetId: string, targetType: ReportTargetType = "recipe") {
  const { t } = useTranslation("recipe");
  const { isPending, run } = useToastAction((error, fallback) =>
    isApiRequestError(error) && error.code === "conflict"
      ? t(targetType === "recipe" ? "report.alreadySent" : "report.alreadySentCollection")
      : apiErrorMessage(error, fallback)
  );

  const send = (reason: ReportReason, note: string) =>
    run(() => createReport({ targetType, targetId, reason, note: note.trim() || undefined }), { success: t("report.sent"), failure: t("report.failed") });

  return { isPending, send };
}
