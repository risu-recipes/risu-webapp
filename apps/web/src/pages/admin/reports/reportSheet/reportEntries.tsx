import type { AdminReportEntry } from "@risu/shared/report";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { formatDate } from "../../../../utils/admin/formatDate";

/** The individual reports: who sent them, why, and their note. */
export const ReportEntries: FC<{ entries: AdminReportEntry[] }> = ({ entries }) => {
  const { t } = useTranslation("admin");
  return (
    <ul className="flex flex-col gap-3">
      {entries.map((entry) => (
        <li key={entry.id} className="flex flex-col gap-0.5">
          <span className="row-title">{t(`reports.reason.${entry.reason}`)}</span>
          <span className="hint">
            {t("reports.reportedBy", { name: entry.reporter?.displayName ?? t("reports.deletedReporter"), date: formatDate(entry.createdAt) })}
          </span>
          {entry.note && <span>{entry.note}</span>}
        </li>
      ))}
    </ul>
  );
};
