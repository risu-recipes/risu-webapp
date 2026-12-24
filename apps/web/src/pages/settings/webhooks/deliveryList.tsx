import type { WebhookDelivery } from "@risu/shared/webhook";
import type { FC } from "react";
import { Card, Chip } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { formatRelativeTime } from "@/utils/dates/formatRelativeTime";
import { deliveryTone, webhookEventKeys } from "./utils/webhookForm";

const reasons = ["timeout", "network_error", "unresolvable", "blocked_target", "webhook_disabled"] as const;

/** What a delivery came to, in a few words: the answer's status, or why there was none. */
export const DeliveryResult: FC<{ delivery: WebhookDelivery }> = ({ delivery }) => {
  const { t } = useTranslation("integrations");
  const reason = reasons.find((known) => known === delivery.error);
  const text =
    delivery.status === "pending"
      ? t("webhooks.deliveries.pending")
      : delivery.status === "success"
        ? t("webhooks.deliveries.ok", { status: delivery.httpStatus ?? "" })
        : delivery.httpStatus
          ? t("webhooks.deliveries.error", { status: delivery.httpStatus })
          : t("webhooks.deliveries.failed", { error: reason ? t(`webhooks.deliveries.reasons.${reason}`) : (delivery.error ?? "") });
  return (
    <Chip size="sm" color={deliveryTone(delivery)} variant="soft">
      {text}
    </Chip>
  );
};

/** The latest deliveries of a webhook with their outcome. */
export const DeliveryList: FC<{ deliveries: WebhookDelivery[]; now: Date }> = ({ deliveries, now }) => {
  const { t } = useTranslation("integrations");
  if (deliveries.length === 0) return <p className="hint px-1">{t("webhooks.deliveries.none")}</p>;
  return (
    <Card className="list-card">
      <ul aria-label={t("webhooks.deliveries.title")}>
        {deliveries.map((delivery) => (
          <li key={delivery.id} className="list-row px-4 py-3">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="row-title">{t(`webhooks.event.${webhookEventKeys[delivery.event]}`)}</span>
              <span className="hint">{formatRelativeTime(delivery.createdAt, now)}</span>
            </span>
            <DeliveryResult delivery={delivery} />
          </li>
        ))}
      </ul>
    </Card>
  );
};
