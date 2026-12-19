import type { ApiKey } from "@risu/shared/apiKey";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { formatDate } from "../../../utils/admin/formatDate";
import { formatRelativeTime } from "../../../utils/formatRelativeTime";
import { grantedAreas } from "../../../utils/integrations/accessText";

interface ApiKeyRowProps {
  apiKey: ApiKey;
  now: Date;
  isDisabled: boolean;
  onRevoke: () => void;
}

/** One key: name, the start of its secret, when it was made, last used and expires, and a revoke button. */
export const ApiKeyRow: FC<ApiKeyRowProps> = ({ apiKey, now, isDisabled, onRevoke }) => {
  const { t } = useTranslation("integrations");
  const used = apiKey.lastUsedAt ? t("apiKeys.lastUsed", { time: formatRelativeTime(apiKey.lastUsedAt, now) }) : t("apiKeys.neverUsed");
  const expires = apiKey.expiresAt && t(new Date(apiKey.expiresAt) <= now ? "apiKeys.expired" : "apiKeys.expires", { date: formatDate(apiKey.expiresAt) });
  return (
    <li className="list-row px-4 py-3">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="row-title truncate">{apiKey.name}</span>
        <span className="hint font-mono">{apiKey.prefix}…</span>
        <span className="hint">{[t("apiKeys.created", { date: formatDate(apiKey.createdAt) }), used, expires].filter(Boolean).join(" · ")}</span>
        <span className="hint">{grantedAreas(apiKey.scopes).map(({ area, level }) => `${t(`access.area.${area}`)}: ${t(`access.level.${level}`)}`).join(", ")}</span>
      </span>
      <Button size="sm" variant="danger-soft" isDisabled={isDisabled} aria-label={t("apiKeys.revokeNamed", { name: apiKey.name })} onPress={onRevoke}>
        {t("apiKeys.revoke")}
      </Button>
    </li>
  );
};
