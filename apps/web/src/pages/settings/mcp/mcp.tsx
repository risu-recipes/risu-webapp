import type { FC, PropsWithChildren } from "react";
import { Accordion, Card } from "@heroui/react";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router";
import { CopyField } from "../../../components/copyField/copyField";
import { SubPage } from "../../../components/subPage/subPage";
import { useAuth } from "../../../contexts/authContext";
import { useInstance } from "../../../hooks/useInstance";
import { integrationsOff } from "../../../utils/integrations/features";
import { claudeCodeCommand, mcpUrl } from "../../../utils/integrations/mcpConfig";
import { FeatureOff } from "../featureOff/featureOff";
import { ClientKey } from "./clientKey";
import { ConnectedApps } from "./connectedApps";
import { Snippet } from "./snippet";

const TOOL_GROUPS = ["recipes", "collections", "shoppingList", "mealPlan", "household", "profile"] as const;
/** Only admins get the admin tools, so only they see them listed */
const ADMIN_TOOL_GROUPS = ["admin"] as const;

/** One client in the setup list */
const ClientItem: FC<PropsWithChildren<{ id: string; title: string }>> = ({ id, title, children }) => (
  <Accordion.Item id={id}>
    <Accordion.Heading>
      <Accordion.Trigger>
        {title}
        <Accordion.Indicator />
      </Accordion.Trigger>
    </Accordion.Heading>
    <Accordion.Panel>
      <Accordion.Body className="flex flex-col gap-2">{children}</Accordion.Body>
    </Accordion.Panel>
  </Accordion.Item>
);

const McpPage: FC = () => {
  const { t } = useTranslation("integrations");
  const { isAdmin } = useAuth();
  const { instance } = useInstance();
  // The configured address, not the one this browser happens to use: OAuth only answers for that one
  const url = mcpUrl(instance?.publicUrl ?? window.location.origin);

  return (
    <SubPage title={t("mcp.title")} backTo="/settings">
      <section className="flex flex-col gap-1">
        <h2 className="section-title">{t("mcp.title")}</h2>
        <p className="hint">{t("mcp.text")}</p>
      </section>

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("mcp.url")}</p>
        <CopyField value={url} label={t("mcp.url")} copyLabel={t("copy")} messages={{ success: t("copied"), failure: t("copyFailed") }} />
        <p className="hint px-1">{t("mcp.urlText")}</p>
      </section>

      <ConnectedApps />

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("mcp.setup")}</p>
        <Card className="list-card">
          <Accordion>
            <ClientItem id="claudeDesktop" title={t("mcp.clients.claudeDesktop")}>
              <p className="hint">{t("mcp.clients.claudeDesktopText")}</p>
            </ClientItem>
            <ClientItem id="claudeCode" title={t("mcp.clients.claudeCode")}>
              <p className="hint">{t("mcp.clients.claudeCodeText")}</p>
              <Snippet label={t("mcp.clients.claudeCode")} text={claudeCodeCommand(url)} />
            </ClientItem>
            <ClientItem id="other" title={t("mcp.clients.other")}>
              <p className="hint">
                <Trans t={t} i18nKey="mcp.clients.otherText" components={{ goto: <Link to="/settings/api-keys" className="text-link" /> }} />
              </p>
              <ClientKey url={url} />
            </ClientItem>
          </Accordion>
        </Card>
      </section>

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("mcp.tools")}</p>
        <Card className="list-card">
          <ul aria-label={t("mcp.tools")}>
            {[...TOOL_GROUPS, ...(isAdmin ? ADMIN_TOOL_GROUPS : [])].map((group) => (
              <li key={group} className="list-row px-4 py-3">
                <span className="flex flex-col">
                  <span className="row-title">{t(`mcp.toolGroup.${group}`)}</span>
                  <span className="hint">{t(`mcp.toolGroupText.${group}`)}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </section>
    </SubPage>
  );
};

/** `/settings/mcp`: the address of the MCP server, the connected AIs, and how to connect common AI clients. */
export const Mcp: FC = () => {
  const { t } = useTranslation("integrations");
  const { instance } = useInstance();
  if (integrationsOff(instance).mcp) return <FeatureOff title={t("mcp.title")} text={t("mcp.text")} />;
  return <McpPage />;
};
