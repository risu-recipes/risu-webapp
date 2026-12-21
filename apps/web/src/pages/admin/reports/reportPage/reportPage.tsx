import type { AdminReportDetail } from "@risu/shared/report";
import type { LucideIcon } from "lucide-react";
import type { FC } from "react";
import type { ReportAction } from "../../../../api/adminReports";
import { Button, buttonVariants, Card } from "@heroui/react";
import { ChefHat, ChevronRight, ExternalLink, FolderHeart, SearchX, User } from "lucide-react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { getReport } from "../../../../api/adminReports";
import { isApiRequestError } from "../../../../api/client";
import { PageState } from "../../../../components/pageState/pageState";
import { SectionError } from "../../../../components/sectionError/sectionError";
import { SubPage } from "../../../../components/subPage/subPage";
import { useAsync } from "../../../../hooks/useAsync";
import { useBack } from "../../../../hooks/useBack";
import { reportActions, reportTargetLinkKey, reportTargetPath } from "../../../../utils/admin/reportActions";
import { reportOwnerName, reportTitle } from "../../../../utils/admin/reportNames";
import { ReportActionDialog } from "./reportActionDialog";
import { ReportEntries } from "./reportEntries";
import { ReportLoading } from "./reportLoading";
import { useReportAction } from "./useReportAction";

const TARGET_ICONS: Record<AdminReportDetail["targetType"], LucideIcon> = { recipe: ChefHat, collection: FolderHeart, user: User };
const LIST_PATH = "/admin/reports";

/** The target of the reports: icon, title, a line on what and whose it is, and the way to open it. */
const TargetCard: FC<{ report: AdminReportDetail }> = ({ report }) => {
  const { t } = useTranslation("admin");
  const Icon = TARGET_ICONS[report.targetType];
  const path = reportTargetPath(report);
  const hint = [
    t(`reports.targetType.${report.targetType}`),
    report.targetType !== "user" && t("reports.by", { name: reportOwnerName(report) }),
    report.available ? report.targetType !== "user" && t("reports.public") : t("reports.notAvailable"),
  ].filter(Boolean).join(" · ");
  return (
    <Card className="list-card">
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="tint-tile" aria-hidden><Icon className="size-5" /></span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="row-title">{reportTitle(report)}</span>
          <span className="hint">{hint}</span>
        </div>
      </div>
      {path && (
        <Link to={path} className="flex min-h-12 items-center gap-3 border-t border-separator px-4 py-3">
          <ExternalLink className="text-muted size-5 shrink-0" aria-hidden />
          <span className="text-link">{t(reportTargetLinkKey(report.targetType))}</span>
          <ChevronRight className="list-chevron" aria-hidden />
        </Link>
      )}
    </Card>
  );
};

/** `/admin/reports/:id`: the reports of one target with the actions an admin has on it. */
export const ReportPage: FC = () => {
  const { t } = useTranslation("admin");
  const { id = "" } = useParams();
  // Back to the list entry the admin came from, so its filter and scroll stay and no second list entry piles up
  const back = useBack(LIST_PATH);
  const load = useCallback(() => getReport(id), [id]);
  const { data, error, retry } = useAsync(load);
  const [confirming, setConfirming] = useState<ReportAction | null>(null);
  const { isPending, act } = useReportAction(
    id,
    back,
    () => {
      setConfirming(null);
      retry();
    }
  );

  if (error) {
    return (
      <SubPage title={t("reports.reportTitle")} backTo={LIST_PATH}>
        {isApiRequestError(error) && error.status === 404 ? (
          <PageState
            icon={SearchX}
            title={t("reports.notFoundTitle")}
            actions={<Link to={LIST_PATH} className={buttonVariants({ variant: "primary" })}>{t("reports.backToList")}</Link>}
          >
            {t("reports.notFoundText")}
          </PageState>
        ) : (
          <SectionError onRetry={retry} />
        )}
      </SubPage>
    );
  }

  return (
    <SubPage title={t("reports.reportTitle")} backTo={LIST_PATH}>
      {!data ? (
        <ReportLoading />
      ) : (
        <>
          <TargetCard report={data} />

          <section className="flex flex-col gap-2">
            <h2 className="hint px-1 font-semibold">{t("reports.entriesTitle", { count: data.reports.length })}</h2>
            <ReportEntries entries={data.reports} />
          </section>

          {data.resolution && (
            <p className="hint px-1">
              {t(`reports.resolution.${data.resolution}`)}
              {data.resolvedBy && ` · ${data.resolvedBy.displayName}`}
              {data.resolutionNote && ` · ${data.resolutionNote}`}
            </p>
          )}

          {reportActions(data).length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="hint px-1 font-semibold">{t("reports.actionsTitle")}</h2>
              {reportActions(data).map((action) => (
                <Button key={action} variant={action === "dismiss" || action === "resolve" ? "secondary" : "danger-soft"} fullWidth isDisabled={isPending} onPress={() => setConfirming(action)}>
                  {t(`reports.action.${action}`)}
                </Button>
              ))}
            </section>
          )}
        </>
      )}
      {confirming && <ReportActionDialog action={confirming} isPending={isPending} onClose={() => setConfirming(null)} onConfirm={(note) => void act(confirming, note)} />}
    </SubPage>
  );
};
