import type { FC } from "react";
import { Card, ListBox } from "@heroui/react";
import { KeyRound, Plug, Server } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";
import { SubPage } from "../../../components/subPage/subPage";
import { useInstance } from "../../../hooks/useInstance";
import { integrationsOff } from "../../../utils/integrations/features";

/** `/settings/apps`: the power tools in one place: API keys, webhooks and connecting an AI (greyed out where the server turned them off). */
export const Apps: FC = () => {
  const { t } = useTranslation("settings");
  const { instance } = useInstance();
  const off = integrationsOff(instance);
  const turnedOff = (isOff: boolean) => (isOff ? t("index.turnedOff") : undefined);

  return (
    <SubPage title={t("index.apps")} backTo="/settings">
      <Card className="list-card">
        <ListBox aria-label={t("index.apps")}>
          <SettingsRow id="api-keys" icon={<KeyRound />} title={t("index.apiKeys")} isDisabled={off.apiKeys} description={turnedOff(off.apiKeys)} href="/settings/api-keys" />
          <SettingsRow id="webhooks" icon={<Plug />} title={t("index.webhooks")} isDisabled={off.webhooks} description={turnedOff(off.webhooks)} href="/settings/webhooks" />
          <SettingsRow id="mcp" icon={<Server />} title={t("index.mcp")} isDisabled={off.mcp} description={turnedOff(off.mcp)} href="/settings/mcp" />
        </ListBox>
      </Card>
    </SubPage>
  );
};
