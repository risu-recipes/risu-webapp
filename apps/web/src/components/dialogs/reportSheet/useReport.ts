import type { ReportReason, ReportTargetType } from "@risu/shared/report";
import { useTranslation } from "react-i18next";
import { isApiRequestError } from "@/api/client";
import { reportCommunityRecipe } from "@/api/communities";
import { createReport } from "@/api/reports";
import { useToastAction } from "@/hooks/useToastAction";
import { apiErrorMessage } from "@/utils/apiErrorMessage";

const ALREADY_SENT = { recipe: "report.alreadySent", collection: "report.alreadySentCollection", user: "report.alreadySentProfile" } as const satisfies Record<ReportTargetType, string>;

/** Sends a report about a recipe, a collection or a person, or about a recipe of the server with `serverKey`; resolves with whether it went through. The failure is told in a toast. */
export function useReport(targetId: string, targetType: ReportTargetType = "recipe", serverKey?: string) {
  const { t } = useTranslation("recipe");
  const { isPending, run } = useToastAction((error, fallback) =>
    isApiRequestError(error) && error.code === "conflict"
      ? t(ALREADY_SENT[targetType])
      : apiErrorMessage(error, fallback)
  );

  const post = async (reason: ReportReason, note: string | undefined) => {
    await (serverKey ? reportCommunityRecipe(serverKey, targetId, { reason, note }) : createReport({ targetType, targetId, reason, note }));
  };
  const send = (reason: ReportReason, note: string) =>
    run(() => post(reason, note.trim() || undefined), { success: t("report.sent"), failure: t("report.failed") });

  return { isPending, send };
}
