import type { AdminReportGroup } from "@risu/shared/report";
import type { FC } from "react";
import type { ReportAction } from "../../../../api/adminReports";
import { Button } from "@heroui/react";
import { ExternalLink } from "lucide-react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { getReport } from "../../../../api/adminReports";
import { SectionLoading } from "../../../../components/loading/sectionLoading";
import { ResponsiveDialog } from "../../../../components/responsiveDialog/responsiveDialog";
import { SectionError } from "../../../../components/sectionError/sectionError";
import { useAsync } from "../../../../hooks/useAsync";
import { reportActions, reportTargetLinkKey, reportTargetPath } from "../../../../utils/admin/reportActions";
import { reportOwnerName, reportTitle } from "../../../../utils/admin/reportNames";
import { ReportActionDialog } from "./reportActionDialog";
import { ReportEntries } from "./reportEntries";
import { useReportAction } from "./useReportAction";

interface ReportSheetProps {
  group: AdminReportGroup;
  onClose: () => void;
  onChanged: () => void;
}

/** The reports of one target with the actions an admin has on it. */
export const ReportSheet: FC<ReportSheetProps> = ({ group, onClose, onChanged }) => {
  const { t } = useTranslation("admin");
  const load = useCallback(() => getReport(group.id), [group.id]);
  const { data, error, retry } = useAsync(load);
  const [confirming, setConfirming] = useState<ReportAction | null>(null);
  const { isPending, act } = useReportAction(
    group.id,
    () => {
      onChanged();
      onClose();
    },
    () => {
      setConfirming(null);
      onChanged();
      retry();
    }
  );
  // The list row can be older than the detail, which the actions must follow
  const current = data ?? group;
  const path = reportTargetPath(current);

  return (
    <>
      <ResponsiveDialog isOpen onOpenChange={(open) => !open && onClose()} title={reportTitle(group)}>
        <ResponsiveDialog.Body className="flex flex-col gap-5">
          <p className="hint">{t("reports.by", { name: reportOwnerName(group) })}</p>
          {path && (
            <Link to={path} className="text-link inline-flex items-center gap-2">
              <ExternalLink className="size-4" aria-hidden />
              {t(reportTargetLinkKey(current.targetType))}
            </Link>
          )}
          {error ? <SectionError onRetry={retry} variant="plain" /> : data ? <ReportEntries entries={data.reports} /> : <SectionLoading />}
          {data?.resolution && (
            <p className="hint">
              {t(`reports.resolution.${data.resolution}`)}
              {data.resolvedBy && ` · ${data.resolvedBy.displayName}`}
              {data.resolutionNote && ` · ${data.resolutionNote}`}
            </p>
          )}
          {reportActions(current).map((action) => (
            <Button key={action} variant={action === "dismiss" || action === "resolve" ? "secondary" : "danger-soft"} fullWidth isDisabled={isPending} onPress={() => setConfirming(action)}>
              {t(`reports.action.${action}`)}
            </Button>
          ))}
        </ResponsiveDialog.Body>
      </ResponsiveDialog>
      {confirming && <ReportActionDialog action={confirming} isPending={isPending} onClose={() => setConfirming(null)} onConfirm={(note) => void act(confirming, note)} />}
    </>
  );
};
