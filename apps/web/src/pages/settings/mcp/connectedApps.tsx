import type { ConnectedApp } from "@risu/shared/mcpAccess";
import type { FC } from "react";
import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ConfirmDialog } from "../../../components/confirmDialog/confirmDialog";
import { EditList } from "../../../components/editList/editList";
import { EditListLoading } from "../../../components/loading/editListLoading";
import { SectionError } from "../../../components/sectionError/sectionError";
import { formatDate } from "../../../utils/admin/formatDate";
import { formatRelativeTime } from "../../../utils/formatRelativeTime";
import { grantedAreas, initialOf } from "../../../utils/integrations/accessText";
import { ConnectedAppSheet } from "./connectedAppSheet";
import { useConnectedApps } from "./useConnectedApps";

/** Settings > Connect an AI: the AIs connected over OAuth, each opening a sheet to change or disconnect it. */
export const ConnectedApps: FC = () => {
  const { t } = useTranslation(["integrations", "common"]);
  const { apps, error, retry, isPending, update, disconnect } = useConnectedApps();
  const [now] = useState(() => new Date());
  const [editing, setEditing] = useState<ConnectedApp | null>(null);
  // Kept after closing, so the dialog keeps its text while it animates out
  const [disconnecting, setDisconnecting] = useState<ConnectedApp | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  const describe = (app: ConnectedApp) => {
    const areas = grantedAreas(app.scopes).map(({ area, level }) => `${t(`access.area.${area}`)}: ${t(`access.level.${level}`)}`);
    const used = app.lastUsedAt ? t("mcp.lastUsed", { time: formatRelativeTime(app.lastUsedAt, now) }) : t("mcp.neverUsed");
    const ends = app.expiresAt ? t("mcp.endsOn", { date: formatDate(app.expiresAt) }) : t("mcp.endsNever");
    // Apps name themselves, so where the codes go and when it connected tell two "Claude Code" apart
    const origin = t("mcp.via", { host: app.redirectHost, date: formatDate(app.createdAt) });
    return `${areas.join(", ") || t("mcp.nothingAllowed")} · ${used} · ${ends} · ${origin}`;
  };

  return (
    <section className="flex flex-col gap-2">
      <p className="section-label px-1">{t("mcp.connected")}</p>
      {error ? (
        <SectionError onRetry={retry} />
      ) : !apps ? (
        <EditListLoading count={2} hasNewButton={false} />
      ) : apps.length === 0 ? (
        <p className="hint px-1">{t("mcp.connectedEmpty")}</p>
      ) : (
        <EditList
          label={t("mcp.connected")}
          items={apps.map((app) => ({
            id: app.id,
            name: app.clientName,
            description: describe(app),
            icon: (
              <span className="connect-tile size-10 text-base" aria-hidden>
                {initialOf(app.clientName)}
              </span>
            ),
            editLabel: t("mcp.edit", { name: app.clientName }),
          }))}
          onSelect={(id) => setEditing(apps.find((app) => app.id === id) ?? null)}
        />
      )}
      {apps && apps.length > 0 && <p className="hint px-1">{t("mcp.idleNote")}</p>}
      <p className="hint px-1">
        <Trans t={t} i18nKey="mcp.keysElsewhere" components={{ goto: <Link to="/settings/api-keys" className="text-link" /> }} />
      </p>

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
    </section>
  );
};
