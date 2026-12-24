import type { FC, PropsWithChildren } from "react";
import { Accordion, Card } from "@heroui/react";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Section } from "@/components/layouts/section/section";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { useInstance } from "@/hooks/useInstance";
import { claudeCodeCommand, mcpUrl } from "@/utils/integrations/mcpConfig";
import { FeatureOff } from "../featureOff/featureOff";
import { integrationsOff } from "../utils/features";
import { ClientKey } from "./clientKey";
import { ConnectedApps } from "./connectedApps";
import { ServerAddress } from "./serverAddress";
import { Snippet } from "./snippet";
import { ToolsRow } from "./toolsRow";
import { useConnectedApps } from "./useConnectedApps";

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
  const { instance } = useInstance();
  const connected = useConnectedApps();
  const hasApps = connected.apps !== undefined && connected.apps.length > 0;
  // The configured address, not the one this browser happens to use: OAuth only answers for that one
  const url = mcpUrl(instance?.publicUrl ?? window.location.origin);

  return (
    <SubPage title={t("mcp.title")} backTo="/settings">
      <ConnectedApps connected={connected} />

      <Section label={t(hasApps ? "mcp.connectAnother" : "mcp.connectFirst")}>
        <ServerAddress url={url} />
      </Section>

      <Section label={t("mcp.setup")}>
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
        <ToolsRow />
        {hasApps && <p className="hint px-1">{t("mcp.idleNote")}</p>}
      </Section>
    </SubPage>
  );
};

/** `/settings/mcp`: the connected AIs, the address of the MCP server to connect another, and how that goes in common AI clients. */
export const Mcp: FC = () => {
  const { t } = useTranslation("integrations");
  const { instance } = useInstance();
  if (integrationsOff(instance).mcp) return <FeatureOff title={t("mcp.title")} text={t("mcp.text")} />;
  return <McpPage />;
};
