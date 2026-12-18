import type { Webhook } from "@risu/shared/webhook";
import type { FC } from "react";
import { Card, Chip } from "@heroui/react";
import { PauseCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatRelativeTime } from "../../../utils/formatRelativeTime";
import { webhookEventKeys } from "../../../utils/integrations/webhookForm";
import { DeliveryResult } from "./deliveryList";

interface WebhookCardProps {
  webhook: Webhook;
  now: Date;
  isSelected: boolean;
  onSelect: () => void;
}

/** One webhook in the list: its address, events and the last delivery; opens the form. */
export const WebhookCard: FC<WebhookCardProps> = ({ webhook, now, isSelected, onSelect }) => {
  const { t } = useTranslation("integrations");
  return (
    <li>
      <Card>
        <button type="button" className="flex w-full flex-col gap-2 text-start" aria-pressed={isSelected} aria-label={webhook.url} onClick={onSelect}>
          <span className="row-title font-mono break-all">{webhook.url}</span>
          <span className="flex flex-wrap gap-1.5">
            {webhook.events.map((event) => (
              <Chip key={event} size="sm" variant="secondary">
                {t(`webhooks.event.${webhookEventKeys[event]}`)}
              </Chip>
            ))}
          </span>
          {!webhook.active ? (
            <span className="hint flex items-center gap-1.5">
              <PauseCircle className="size-4" aria-hidden />
              {webhook.disabledReason === "failures" ? t("webhooks.pausedFailures") : t("webhooks.paused")}
            </span>
          ) : webhook.lastDelivery ? (
            <span className="hint flex items-center gap-2">
              <DeliveryResult delivery={webhook.lastDelivery} />
              {formatRelativeTime(webhook.lastDelivery.createdAt, now)}
            </span>
          ) : (
            <span className="hint">{t("webhooks.noDelivery")}</span>
          )}
        </button>
      </Card>
    </li>
  );
};
