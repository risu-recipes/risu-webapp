import type { Webhook } from "@risu/shared/webhook";
import type { FC, FormEvent } from "react";
import type { WebhookDraft } from "../../../utils/integrations/webhookForm";
import { Button, Card, Checkbox, CheckboxGroup, Description, FieldError, Form, Input, Label, Switch, TextField } from "@heroui/react";
import { webhookEvents } from "@risu/shared/webhook";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { draftOf, emptyWebhookDraft, validateWebhookDraft, webhookEventKeys } from "../../../utils/integrations/webhookForm";

interface WebhookFormProps {
  /** The saved webhook; undefined for a new one */
  webhook?: Webhook;
  isPending: boolean;
  onSave: (draft: WebhookDraft) => Promise<boolean>;
  onTest: () => void;
  onRegenerate: () => void;
  onDelete: () => void;
  /** Closes the form of a new webhook */
  onCancel: () => void;
}

/** Address, events and on/off switch of a webhook, with test, new secret and delete for a saved one. */
export const WebhookForm: FC<WebhookFormProps> = ({ webhook, isPending, onSave, onTest, onRegenerate, onDelete, onCancel }) => {
  const { t } = useTranslation("integrations");
  const [draft, setDraft] = useState<WebhookDraft>(() => (webhook ? draftOf(webhook) : emptyWebhookDraft));
  const [error, setError] = useState<ReturnType<typeof validateWebhookDraft>>(null);
  const urlError = error === "urlRequired" || error === "urlInvalid" ? error : null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const found = validateWebhookDraft(draft);
    setError(found);
    if (found) return;
    if (await onSave(draft) && !webhook) setDraft(emptyWebhookDraft);
  };

  return (
    <Card>
      <Form className="flex flex-col gap-4" validationBehavior="aria" onSubmit={handleSubmit}>
        <TextField fullWidth type="url" value={draft.url} onChange={(url) => setDraft({ ...draft, url })} isInvalid={urlError !== null}>
          <Label>{t("webhooks.url")}</Label>
          <Input placeholder="https://" />
          <FieldError>{urlError ? t(`webhooks.errors.${urlError}`) : ""}</FieldError>
        </TextField>
        <CheckboxGroup value={draft.events} onChange={(events) => setDraft({ ...draft, events: events as WebhookDraft["events"] })} isInvalid={error === "eventsRequired"} aria-label={t("webhooks.events")}>
          <Label>{t("webhooks.events")}</Label>
          {webhookEvents.map((event) => (
            <Checkbox key={event} value={event}>
              <Checkbox.Content>
                <Checkbox.Control>
                  <Checkbox.Indicator />
                </Checkbox.Control>
                {t(`webhooks.event.${webhookEventKeys[event]}`)}
              </Checkbox.Content>
            </Checkbox>
          ))}
          <FieldError>{error === "eventsRequired" ? t("webhooks.errors.eventsRequired") : ""}</FieldError>
        </CheckboxGroup>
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
        {webhook && (
          <Button variant="secondary" fullWidth isDisabled={isPending} onPress={onRegenerate}>
            {t("webhooks.regenerate")}
          </Button>
        )}
        <div className="grid grid-cols-2 gap-2">
          {webhook && (
            <Button variant="secondary" isDisabled={isPending} onPress={onTest}>
              {t("webhooks.test")}
            </Button>
          )}
          <Button type="submit" variant="primary" isPending={isPending} className={webhook ? "" : "col-span-2"}>
            {webhook ? t("webhooks.save") : t("webhooks.add")}
          </Button>
        </div>
        {webhook ? (
          <Button variant="danger-soft" fullWidth isDisabled={isPending} onPress={onDelete}>
            {t("webhooks.delete")}
          </Button>
        ) : (
          <Button variant="ghost" fullWidth onPress={onCancel}>
            {t("webhooks.cancel")}
          </Button>
        )}
      </Form>
    </Card>
  );
};
