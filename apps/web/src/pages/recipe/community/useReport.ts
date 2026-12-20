import type { ReportReason, ReportTargetType } from "@risu/shared/report";
import { toast } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { isApiRequestError } from "../../../api/client";
import { createReport } from "../../../api/reports";
import { apiErrorMessage } from "../../../utils/apiErrorMessage";

/** Sends a report about a recipe or a collection; resolves with whether it went through. The failure is told in a toast. */
export function useReport(targetId: string, targetType: ReportTargetType = "recipe") {
  const { t } = useTranslation("recipe");
  const [isPending, setIsPending] = useState(false);

  const send = async (reason: ReportReason, note: string): Promise<boolean> => {
    setIsPending(true);
    try {
      await createReport({ targetType, targetId, reason, note: note.trim() || undefined });
      toast.success(t("report.sent"));
      return true;
    } catch (error) {
      console.error(error);
      const isDuplicate = isApiRequestError(error) && error.code === "conflict";
      toast.danger(isDuplicate ? t(targetType === "recipe" ? "report.alreadySent" : "report.alreadySentCollection") : apiErrorMessage(error, t("report.failed")));
      return false;
    } finally {
      setIsPending(false);
    }
  };

  return { isPending, send };
}
