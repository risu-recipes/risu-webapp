import type { FC } from "react";
import type { WebhookDraft, WebhookFormError } from "../../../utils/integrations/webhookForm";
import { Checkbox, CheckboxGroup, FieldError, Input, Label, TextField } from "@heroui/react";
import { webhookEvents } from "@risu/shared/webhook";
import { useTranslation } from "react-i18next";
import { webhookEventKeys } from "../../../utils/integrations/webhookForm";

interface WebhookFieldsProps {
  draft: WebhookDraft;
  onChange: (draft: WebhookDraft) => void;
  error: WebhookFormError | null;
}

/** The address and the events of a webhook, for the sheet that adds a webhook and edits one. */
export const WebhookFields: FC<WebhookFieldsProps> = ({ draft, onChange, error }) => {
  const { t } = useTranslation("integrations");
  const urlError = error === "urlRequired" || error === "urlInvalid" ? error : null;
  return (
    <>
      <TextField fullWidth type="url" value={draft.url} onChange={(url) => onChange({ ...draft, url })} isInvalid={urlError !== null}>
        <Label>{t("webhooks.url")}</Label>
        <Input placeholder="https://" />
        <FieldError>{urlError ? t(`webhooks.errors.${urlError}`) : ""}</FieldError>
      </TextField>
      <CheckboxGroup value={draft.events} onChange={(events) => onChange({ ...draft, events: events as WebhookDraft["events"] })} isInvalid={error === "eventsRequired"} aria-label={t("webhooks.events")}>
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
    </>
  );
};
