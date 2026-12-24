import type { ConnectedApp } from "@risu/shared/mcpAccess";
import type { FC } from "react";
import type { useConnectedApps } from "./useConnectedApps";
import { Card, Description, Label, ListBox } from "@heroui/react";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/components/dialogs/confirmDialog/confirmDialog";
import { Section } from "@/components/layouts/section/section";
import { EditListLoading } from "@/components/loading/editListLoading";
import { SectionError } from "@/components/states/sectionError/sectionError";
import { formatDate } from "@/utils/dates/formatDate";
import { formatRelativeTime } from "@/utils/dates/formatRelativeTime";
import { initialOf } from "@/utils/integrations/accessText";
import { ConnectedAppSheet } from "./connectedAppSheet";

interface ConnectedAppsProps {
  connected: ReturnType<typeof useConnectedApps>;
}

/** The AIs connected over OAuth, each opening a sheet to change what it may do or to disconnect it. Nothing while there is none. */
export const ConnectedApps: FC<ConnectedAppsProps> = ({ connected: { apps, error, retry, isPending, update, disconnect } }) => {
  const { t } = useTranslation("integrations");
  const [now] = useState(() => new Date());
  const [editing, setEditing] = useState<ConnectedApp | null>(null);
  // Kept after closing, so the dialog keeps its text while it animates out
  const [disconnecting, setDisconnecting] = useState<ConnectedApp | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  // The confirmation stays until it has closed, also after the last one went
  if (apps?.length === 0 && !disconnecting) return null;

  const describe = (app: ConnectedApp) => {
    const used = app.lastUsedAt ? t("mcp.lastUsed", { time: formatRelativeTime(app.lastUsedAt, now) }) : t("mcp.neverUsed");
    const ends = app.expiresAt ? t("mcp.endsOn", { date: formatDate(app.expiresAt) }) : t("mcp.endsNever");
    return `${used} · ${ends}`;
  };

  return (
    <>
      {error ? (
        <Section label={t("mcp.connected")}>
          <SectionError onRetry={retry} />
        </Section>
      ) : !apps ? (
        <Section label={t("mcp.connected")}>
          <EditListLoading count={1} hasNewButton={false} />
        </Section>
      ) : apps.length > 0 && (
        <Section label={t("mcp.connected")}>
          <Card className="list-card">
            <ListBox aria-label={t("mcp.connected")}>
              {apps.map((app) => (
                <ListBox.Item key={app.id} id={app.id} textValue={app.clientName} onAction={() => setEditing(app)}>
                  <span className="connect-tile size-10 text-base" aria-hidden>
                    {initialOf(app.clientName)}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <Label className="row-title">
                      <bdi>{app.clientName}</bdi>
                    </Label>
                    <Description>{describe(app)}</Description>
                  </div>
                  <ChevronRight className="list-chevron" aria-hidden />
                </ListBox.Item>
              ))}
            </ListBox>
          </Card>
        </Section>
      )}

      {editing && (
        <ConnectedAppSheet
          key={editing.id}
          app={editing}
          isPending={isPending}
          onSave={(input) => update(editing.id, input)}
          onClose={() => setEditing(null)}
          onDisconnect={() => {
            setDisconnecting(editing);
            setEditing(null);
            setIsConfirmOpen(true);
          }}
        />
      )}
      <ConfirmDialog
        isOpen={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
        title={t("mcp.disconnectTitle", { name: disconnecting?.clientName })}
        confirmLabel={t("mcp.disconnect")}
        isPending={isPending}
        onConfirm={async () => {
          if (disconnecting) await disconnect(disconnecting.id);
          setIsConfirmOpen(false);
        }}
      >
        <p>{t("mcp.disconnectText", { name: disconnecting?.clientName })}</p>
      </ConfirmDialog>
    </>
  );
};
