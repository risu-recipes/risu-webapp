import type { Webhook, WebhookDelivery } from "@risu/shared/webhook";
import type { FC } from "react";
import type { WebhookDraft } from "../../../utils/integrations/webhookForm";
import { Button, Description, Label, Switch } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AsyncButton } from "../../../components/asyncButton/asyncButton";
import { CopyField } from "../../../components/copyField/copyField";
import { RowsLoading } from "../../../components/loading/rowsLoading";
import { draftOf, emptyWebhookDraft, validateWebhookDraft } from "../../../utils/integrations/webhookForm";
import { SecretSheet } from "../secretSheet/secretSheet";
import { DeliveryList } from "./deliveryList";
import { WebhookFields } from "./webhookFields";

interface WebhookSheetProps {
  /** The saved webhook to edit; not set for a new one */
  webhook?: Webhook;
  /** Its recent deliveries; undefined while they load */
  deliveries?: WebhookDelivery[];
  now: Date;
  isPending: boolean;
  /** The signing secret to show: of the webhook just added, or a new one for a saved webhook */
  secret: string | null;
  /** Adds or saves the webhook; true when it worked */
  onSubmit: (draft: WebhookDraft) => Promise<boolean>;
  onTest: () => Promise<unknown>;
  onRegenerate: () => void;
  onDelete: () => void;
  onClose: () => void;
}

/**
 * Address and events of a webhook, in one sheet for adding and for editing a saved one (with the on/off switch,
 * test, new secret, delete and recent deliveries). A secret that was made shows in the same sheet to copy.
 */
export const WebhookSheet: FC<WebhookSheetProps> = ({ webhook, deliveries, now, isPending, secret, onSubmit, onTest, onRegenerate, onDelete, onClose }) => {
  const { t } = useTranslation("integrations");
  const [draft, setDraft] = useState<WebhookDraft>(() => (webhook ? draftOf(webhook) : emptyWebhookDraft));
  const [error, setError] = useState<ReturnType<typeof validateWebhookDraft>>(null);

  const submit = async () => {
    const found = validateWebhookDraft(draft);
    setError(found);
    if (!found) await onSubmit(draft);
  };

  return (
    <SecretSheet
      title={webhook ? t("webhooks.editTitle") : t("webhooks.newTitle")}
      revealTitle={t("webhooks.secretTitle")}
      submitLabel={webhook ? t("webhooks.save") : t("webhooks.submit")}
      warning={t("webhooks.secretWarning")}
      isPending={isPending}
      reveal={secret && <CopyField value={secret} label={t("webhooks.secretTitle")} copyLabel={t("copy")} messages={{ success: t("copied"), failure: t("copyFailed") }} />}
      onSubmit={submit}
      onClose={onClose}
      after={
        webhook && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <AsyncButton variant="secondary" fullWidth isDisabled={isPending} onPress={onTest}>
                {t("webhooks.test")}
              </AsyncButton>
              <Button variant="secondary" fullWidth isDisabled={isPending} onPress={onRegenerate}>
                {t("webhooks.regenerate")}
              </Button>
            </div>
            <section className="flex flex-col gap-2">
              <p className="section-label px-1">{t("webhooks.deliveries.title")}</p>
              {deliveries ? <DeliveryList deliveries={deliveries} now={now} /> : <RowsLoading count={2} trailing="chip" />}
            </section>
            <Button variant="danger-soft" fullWidth isDisabled={isPending} onPress={onDelete}>
              {t("webhooks.delete")}
            </Button>
          </>
        )
      }
    >
      <WebhookFields draft={draft} onChange={setDraft} error={error} />
      {webhook && (
        <Switch className="switch--row" isSelected={draft.active} onChange={(active) => setDraft({ ...draft, active })}>
          <Switch.Content>
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
            <Label>{t("webhooks.active")}</Label>
          </Switch.Content>
          <Description>{webhook.disabledReason === "failures" ? t("webhooks.pausedFailures") : t("webhooks.activeText")}</Description>
        </Switch>
      )}
    </SecretSheet>
  );
};
