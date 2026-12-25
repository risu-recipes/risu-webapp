import type { AdminReportEntry } from "@risu/shared/report";
import type { FC } from "react";
import { Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { formatDate } from "@/utils/dates/formatDate";

/** The individual reports in a card: the reason, who sent it and when, and their note. */
export const ReportEntries: FC<{ entries: AdminReportEntry[] }> = ({ entries }) => {
  const { t } = useTranslation("admin");
  return (
    <Card className="list-card">
      <ul>
        {entries.map((entry) => (
          <li key={entry.id} className="list-row flex-col items-start gap-0.5 px-4 py-3">
            <span className="row-title">{t(`reports.reason.${entry.reason}`)}</span>
            <span className="hint">
              {t("reports.reportedBy", { name: entry.reporter?.displayName ?? (entry.reporterServer ? t("reports.serverReporter", { server: entry.reporterServer }) : t("reports.deletedReporter")), date: formatDate(entry.createdAt) })}
            </span>
            {entry.note && <span>{entry.note}</span>}
          </li>
        ))}
      </ul>
    </Card>
  );
};
