import type { FC } from "react";
import { Accordion, Button, Card, Dropdown } from "@heroui/react";
import { Download, Lock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ErrorState } from "../../../components/errorState/errorState";
import { SectionLoading } from "../../../components/loading/sectionLoading";
import { SubPage } from "../../../components/subPage/subPage";
import { useToastAction } from "../../../hooks/useToastAction";
import { LogFilters } from "./logFilters";
import { LogRow } from "./logRow";
import { useAdminLogs } from "./useAdminLogs";

/** `/admin/logs`: the recent log entries of the server, filtered and searched, newest first. */
export const Logs: FC = () => {
  const { t } = useTranslation("admin");
  const { filters, update, page, setPage, pages, data, error, retry, autoRefresh, setAutoRefresh, download } = useAdminLogs();
  const { isPending, run } = useToastAction();

  if (error) return <ErrorState onRetry={retry} />;

  const save = (format: "text" | "ndjson") => void run(() => download(format), { failure: t("logs.downloadFailed") });

  return (
    <SubPage title={t("logs.title")} backTo="/admin">
      <LogFilters filters={filters} onChange={update} autoRefresh={autoRefresh} onAutoRefreshChange={setAutoRefresh} />

      <div className="flex items-center justify-between gap-2 px-1">
        <span className="hint" aria-live="polite">
          {data ? t("logs.count", { count: data.total }) : ""}
        </span>
        <Dropdown>
          <Button size="sm" variant="secondary" isPending={isPending}>
            <Download />
            {t("logs.download")}
          </Button>
          <Dropdown.Popover>
            <Dropdown.Menu aria-label={t("logs.download")}>
              <Dropdown.Item id="text" textValue={t("logs.downloadText")} onAction={() => save("text")}>
                {t("logs.downloadText")}
              </Dropdown.Item>
              <Dropdown.Item id="ndjson" textValue={t("logs.downloadJson")} onAction={() => save("ndjson")}>
                {t("logs.downloadJson")}
              </Dropdown.Item>
            </Dropdown.Menu>
          </Dropdown.Popover>
        </Dropdown>
      </div>

      {!data ? (
        <SectionLoading />
      ) : data.items.length === 0 ? (
        <p className="hint px-1">{t("logs.empty")}</p>
      ) : (
        <Card className="list-card">
          <Accordion allowsMultipleExpanded aria-label={t("logs.title")}>
            {data.items.map((entry) => (
              <LogRow key={entry.id} entry={entry} />
            ))}
          </Accordion>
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

      <p className="hint flex items-center gap-2 px-1">
        <Lock className="size-4 shrink-0" aria-hidden />
        {t("logs.privacy")}
      </p>
    </SubPage>
  );
};
