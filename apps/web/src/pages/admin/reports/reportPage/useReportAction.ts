import type { ReportAction } from "@risu/shared/report";
import { useTranslation } from "react-i18next";
import { actOnReport } from "@/api/adminReports";
import { useToastAction } from "@/hooks/useToastAction";

/**
 * `onFailed` runs after a failure: a conflict usually means the group changed meanwhile, so the caller reloads
 * it
 */
export function useReportAction(reportId: string, onDone: () => void, onFailed: () => void) {
  const { t } = useTranslation("admin");
  const { isPending, run } = useToastAction();

  return {
    isPending,
    act: async (action: ReportAction, note: string): Promise<void> => {
      const done = await run(() => actOnReport(reportId, action, note.trim() || undefined), {
        success: t(`reports.done.${action}`),
        failure: t("reports.actionFailed"),
      });
      if (done) onDone();
      else onFailed();
    },
  };
}
