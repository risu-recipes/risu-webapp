import type { FC } from "react";
import { Accordion, Button, Card } from "@heroui/react";
import { KeyRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CopyField } from "../../../components/copyField/copyField";
import { SubPage } from "../../../components/subPage/subPage";
import { useAuth } from "../../../contexts/authContext";
import { useInstance } from "../../../hooks/useInstance";
import { integrationsOff } from "../../../utils/integrations/features";
import { claudeCodeCommand, claudeDesktopConfig, jsonConfig, KEY_PLACEHOLDER, mcpUrl } from "../../../utils/integrations/mcpConfig";
import { CreatedSecret } from "../apiKeys/createdSecret";
import { FeatureOff } from "../featureOff/featureOff";
import { Snippet } from "./snippet";
import { useMcpKey } from "./useMcpKey";

const TOOL_GROUPS = ["recipes", "collections", "shoppingList", "mealPlan", "household", "profile"] as const;
/** Only admins get the admin tools, so only they see them listed */
const ADMIN_TOOL_GROUPS = ["admin"] as const;

const McpPage: FC = () => {
  const { t } = useTranslation("integrations");
  const { isAdmin } = useAuth();
  const { secret, isPending, createKey, dismiss } = useMcpKey();
  const url = mcpUrl(window.location.origin);
  const key = secret ?? KEY_PLACEHOLDER;

  return (
    <SubPage title={t("mcp.title")} backTo="/settings">
      <section className="flex flex-col gap-1">
        <h2 className="section-title">{t("mcp.title")}</h2>
        <p className="hint">{t("mcp.text")}</p>
      </section>

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("mcp.url")}</p>
        <CopyField value={url} label={t("mcp.url")} copyLabel={t("copy")} messages={{ success: t("copied"), failure: t("copyFailed") }} />
      </section>

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("mcp.key")}</p>
        {secret ? (
          <CreatedSecret
            title={t("mcp.keyCreated")}
            warning={t("mcp.keyWarning")}
            secret={secret}
            messages={{ copy: t("copy"), copied: t("copied"), copyFailed: t("copyFailed"), close: t("close") }}
            onDismiss={dismiss}
          />
        ) : (
          <Card className="gap-3">
            <p className="hint">{t("mcp.keyText")}</p>
            {isAdmin && <p className="hint">{t("mcp.adminKeyText")}</p>}
            <Button variant="secondary" fullWidth isPending={isPending} onPress={() => void createKey()}>
              <KeyRound />
              {t("mcp.createKey")}
            </Button>
          </Card>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("mcp.setup")}</p>
        <Card className="list-card">
          <Accordion>
            <Accordion.Item id="claudeCode">
              <Accordion.Heading>
                <Accordion.Trigger>
                  {t("mcp.clients.claudeCode")}
                  <Accordion.Indicator />
                </Accordion.Trigger>
              </Accordion.Heading>
              <Accordion.Panel>
                <Accordion.Body className="flex flex-col gap-2">
                  <p className="hint">{t("mcp.clients.claudeCodeText")}</p>
                  <Snippet label={t("mcp.clients.claudeCode")} text={claudeCodeCommand(url, key)} />
                </Accordion.Body>
              </Accordion.Panel>
            </Accordion.Item>
            <Accordion.Item id="claudeDesktop">
              <Accordion.Heading>
                <Accordion.Trigger>
                  {t("mcp.clients.claudeDesktop")}
                  <Accordion.Indicator />
                </Accordion.Trigger>
              </Accordion.Heading>
              <Accordion.Panel>
                <Accordion.Body className="flex flex-col gap-2">
                  <p className="hint">{t("mcp.clients.claudeDesktopText")}</p>
                  <Snippet label={t("mcp.clients.claudeDesktop")} text={claudeDesktopConfig(url, key)} />
                </Accordion.Body>
              </Accordion.Panel>
            </Accordion.Item>
            <Accordion.Item id="other">
              <Accordion.Heading>
                <Accordion.Trigger>
                  {t("mcp.clients.other")}
                  <Accordion.Indicator />
                </Accordion.Trigger>
              </Accordion.Heading>
              <Accordion.Panel>
                <Accordion.Body className="flex flex-col gap-2">
                  <p className="hint">{t("mcp.clients.otherText")}</p>
                  <Snippet label={t("mcp.clients.other")} text={jsonConfig(url, key)} />
                </Accordion.Body>
              </Accordion.Panel>
            </Accordion.Item>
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

/** `/settings/mcp`: the address of the MCP server and how to connect common AI clients to it. */
export const Mcp: FC = () => {
  const { t } = useTranslation("integrations");
  const { instance } = useInstance();
  if (integrationsOff(instance).mcp) return <FeatureOff title={t("mcp.title")} text={t("mcp.text")} />;
  return <McpPage />;
};
