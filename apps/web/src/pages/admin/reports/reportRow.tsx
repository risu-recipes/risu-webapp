import type { AdminReportGroup } from "@risu/shared/report";
import type { FC } from "react";
import { Chip, ListBox } from "@heroui/react";
import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatDate } from "@/utils/dates/formatDate";
import { reportOwnerName, reportTitle } from "./utils/reportNames";

interface ReportRowProps {
  group: AdminReportGroup;
}

/** One reported target: its title and owner (a person is only called one), the reasons, how many reports and when the last came. */
export const ReportRow: FC<ReportRowProps> = ({ group }) => {
  const { t } = useTranslation("admin");
  const title = reportTitle(group);
  const reasons = group.reasons.map((reason) => t(`reports.reason.${reason}`)).join(", ");
  return (
    <ListBox.Item id={group.id} textValue={title} href={`/admin/reports/${encodeURIComponent(group.id)}`}>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          <span className="row-title truncate">{title}</span>
          {!group.available && (
            <Chip size="sm">
              {t("reports.unavailable")}
            </Chip>
          )}
        </span>
        <span className="hint truncate">{group.targetType === "user" ? t("reports.targetType.user") : t("reports.by", { name: reportOwnerName(group) })}</span>
        <span className="hint">{reasons}</span>
        <span className="hint">{t("reports.countAndDate", { count: group.count, date: formatDate(group.latestAt) })}</span>
      </div>
      <ChevronRight className="list-chevron" aria-hidden />
    </ListBox.Item>
  );
};
