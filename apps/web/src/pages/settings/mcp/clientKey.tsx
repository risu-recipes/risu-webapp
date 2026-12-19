import type { FC } from "react";
import { Button } from "@heroui/react";
import { KeyRound } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { jsonConfig, KEY_PLACEHOLDER } from "../../../utils/integrations/mcpConfig";
import { ClientKeySheet } from "./clientKeySheet";
import { Snippet } from "./snippet";

interface ClientKeyProps {
  url: string;
}

/** For MCP clients that cannot log in by themselves: the example config and a button that opens the sheet to make a key. */
export const ClientKey: FC<ClientKeyProps> = ({ url }) => {
  const { t } = useTranslation("integrations");
  const [adding, setAdding] = useState(false);

  return (
    <div className="flex flex-col gap-3">
      <Snippet label={t("mcp.clients.other")} text={jsonConfig(url, KEY_PLACEHOLDER)} />
      <Button variant="secondary" fullWidth onPress={() => setAdding(true)}>
        <KeyRound />
        {t("mcp.createKey")}
      </Button>
      {adding && <ClientKeySheet url={url} onClose={() => setAdding(false)} />}
    </div>
  );
};
