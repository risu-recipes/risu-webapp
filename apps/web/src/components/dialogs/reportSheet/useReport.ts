import type { ReportReason, ReportTargetType } from "@risu/shared/report";
import { useTranslation } from "react-i18next";
import { isApiRequestError } from "@/api/client";
import { createReport } from "@/api/reports";
import { useToastAction } from "@/hooks/useToastAction";
import { apiErrorMessage } from "@/utils/apiErrorMessage";

const ALREADY_SENT = { recipe: "report.alreadySent", collection: "report.alreadySentCollection", user: "report.alreadySentProfile" } as const satisfies Record<ReportTargetType, string>;

/** Sends a report about a recipe, a collection or a person; resolves with whether it went through. The failure is told in a toast. */
export function useReport(targetId: string, targetType: ReportTargetType = "recipe") {
  const { t } = useTranslation("recipe");
  const { isPending, run } = useToastAction((error, fallback) =>
    isApiRequestError(error) && error.code === "conflict"
      ? t(ALREADY_SENT[targetType])
      : apiErrorMessage(error, fallback)
  );

  const send = (reason: ReportReason, note: string) =>
    run(() => createReport({ targetType, targetId, reason, note: note.trim() || undefined }), { success: t("report.sent"), failure: t("report.failed") });

  return { isPending, send };
}
