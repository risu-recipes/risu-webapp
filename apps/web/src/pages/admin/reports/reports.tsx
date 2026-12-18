import type { AdminReportGroup } from "@risu/shared/report";
import type { FC } from "react";
import type { ReportTab } from "./useAdminReports";
import { Button, Card, ListBox } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ErrorState } from "../../../components/errorState/errorState";
import { SectionLoading } from "../../../components/loading/sectionLoading";
import { SegmentedControl } from "../../../components/segmentedControl/segmentedControl";
import { SubPage } from "../../../components/subPage/subPage";
import { ReportRow } from "./reportRow";
import { ReportSheet } from "./reportSheet/reportSheet";
import { useAdminReports } from "./useAdminReports";

/** `/admin/reports`: reported recipes, collections and users, open or resolved; open one to act on it. */
export const Reports: FC = () => {
  const { t } = useTranslation("admin");
  const { tab, setTab, page, setPage, pages, data, error, retry, reload } = useAdminReports();
  const [opened, setOpened] = useState<AdminReportGroup | null>(null);

  if (error) return <ErrorState onRetry={retry} />;

  return (
    <SubPage title={t("reports.title")} backTo="/admin">
      <SegmentedControl<ReportTab>
        label={t("reports.title")}
        options={[{ id: "open", label: t("reports.open") }, { id: "closed", label: t("reports.resolved") }]}
        value={tab}
        onChange={setTab}
      />

      {!data ? (
        <SectionLoading />
      ) : data.items.length === 0 ? (
        <p className="hint px-1">{t(tab === "open" ? "reports.emptyOpen" : "reports.emptyResolved")}</p>
      ) : (
        <Card className="list-card">
          <ListBox aria-label={t("reports.title")}>
            {data.items.map((group) => (
              <ReportRow key={group.id} group={group} onOpen={() => setOpened(group)} />
            ))}
          </ListBox>
        </Card>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-between gap-2">
          <Button variant="secondary" isDisabled={page <= 1} onPress={() => setPage(page - 1)}>
            {t("users.previous")}
          </Button>
          <span className="hint">{t("users.page", { page, pages })}</span>
          <Button variant="secondary" isDisabled={page >= pages} onPress={() => setPage(page + 1)}>
            {t("users.next")}
          </Button>
        </div>
      )}

      <p className="hint px-1">{t("reports.note")}</p>

      {opened && <ReportSheet key={opened.id} group={opened} onClose={() => setOpened(null)} onChanged={reload} />}
    </SubPage>
  );
};
