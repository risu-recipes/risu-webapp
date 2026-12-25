import type { CommunityPreview as Preview } from "@risu/shared/community";
import type { FC } from "react";
import { Card } from "@heroui/react";
import { Server } from "lucide-react";
import { useTranslation } from "react-i18next";
import { hostOf } from "./utils/hostOf";

/** The community an invite leads to: its name, what joining means and the servers in it. */
export const CommunityPreview: FC<{ preview: Preview }> = ({ preview: { name, servers } }) => {
  const { t } = useTranslation("communities");
  return (
    <section className="flex flex-col gap-2" role="status">
      <h3 className="row-title">{name}</h3>
      <p className="hint">{t("join.explain")}</p>
      <Card className="list-card">
        <ul aria-label={t("join.servers", { name })}>
          {servers.map((server) => (
            <li key={server.origin} className="list-row px-4 py-2">
              <Server className="text-muted size-4 shrink-0" aria-hidden />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="row-title truncate">{server.name}</span>
                <span className="hint truncate">{server.isAdmin ? `${hostOf(server.origin)} · ${t("page.admin")}` : hostOf(server.origin)}</span>
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
};
