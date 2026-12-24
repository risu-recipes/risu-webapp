import type { FC } from "react";
import { Accordion, Button, Card } from "@heroui/react";
import { Download, FileBraces, FileText } from "lucide-react";
import { useTranslation } from "react-i18next";
import { MenuSheet } from "@/components/dialogs/menuSheet/menuSheet";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { RowsLoading } from "@/components/loading/rowsLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { useToastAction } from "@/hooks/useToastAction";
import { Pager } from "../pagedList/pager";
import { LockNote } from "./lockNote";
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
        <MenuSheet
          label={t("logs.download")}
          title={t("logs.download")}
          trigger={(open) => (
            <Button size="sm" variant="secondary" isPending={isPending} onPress={open}>
              <Download />
              {t("logs.download")}
            </Button>
          )}
          items={[
            { id: "text", title: t("logs.downloadText"), icon: <FileText />, onPress: () => save("text") },
            { id: "ndjson", title: t("logs.downloadJson"), icon: <FileBraces />, onPress: () => save("ndjson") },
          ]}
        />
      </div>

      {!data ? (
        <RowsLoading trailing="chevron" />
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

      <Pager page={page} pages={pages} onPage={setPage} />

      <LockNote>{t("logs.privacy")}</LockNote>
    </SubPage>
  );
};
