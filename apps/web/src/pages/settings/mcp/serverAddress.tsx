import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { Copy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { copyText } from "@/utils/clipboard";

/** The address of the MCP server with the button that copies it, which is all most AI apps need. */
export const ServerAddress: FC<{ url: string }> = ({ url }) => {
  const { t } = useTranslation("integrations");
  return (
    <Card className="list-card divide-border divide-y">
      <div className="server-address" role="group" aria-label={t("mcp.url")}>
        <div className="min-w-0 flex-1">
          <p className="hint text-xs">{t("mcp.url")}</p>
          <output className="server-address__value">{url}</output>
        </div>
        <Button variant="primary" onPress={() => void copyText(url, { success: t("copied"), failure: t("copyFailed") })}>
          <Copy />
          {t("copy")}
        </Button>
      </div>
      <p className="hint px-4 py-3">{t("mcp.urlText")}</p>
    </Card>
  );
};
