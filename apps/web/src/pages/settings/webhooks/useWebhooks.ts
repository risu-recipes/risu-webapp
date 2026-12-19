import type { CreatedWebhook, Webhook } from "@risu/shared/webhook";
import type { WebhookDraft } from "../../../utils/integrations/webhookForm";
import { toast } from "@heroui/react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { createWebhook, deleteWebhook, getWebhook, listWebhooks, regenerateWebhookSecret, sendTestWebhook, updateWebhook } from "../../../api/webhooks";
import { useAsync } from "../../../hooks/useAsync";
import { useToastAction } from "../../../hooks/useToastAction";
import { webhookInput, webhookPatch } from "../../../utils/integrations/webhookForm";

/** Which webhook the edit sheet shows: one of the list, or none */
export type Selection = string | null;

/** The webhooks of the user: the list, the one being edited with its deliveries, and what can be done to it. */
export function useWebhooks() {
  const { t } = useTranslation("integrations");
  const [version, setVersion] = useState(0);
  const [selected, setSelected] = useState<Selection>(null);
  // Shown once, in a sheet, until it is closed
  const [secret, setSecret] = useState<CreatedWebhook["secret"] | null>(null);
  const { isPending, run } = useToastAction();
  const { data: webhooks, error, retry } = useAsync<Webhook[]>(listWebhooks, version);
  const loadDetail = useCallback(() => (selected ? getWebhook(selected) : Promise.resolve(null)), [selected]);
  const { data: detail } = useAsync(loadDetail, version);
  const reload = () => setVersion((count) => count + 1);

  return {
    webhooks,
    error,
    retry,
    isPending,
    selected,
    select: setSelected,
    /** The saved webhook behind the sheet and its recent deliveries; undefined while loading */
    detail: detail ?? undefined,
    secret,
    dismissSecret: () => setSecret(null),
    create: async (draft: WebhookDraft): Promise<boolean> => {
      const result: { created?: CreatedWebhook } = {};
      const done = await run(async () => {
        result.created = await createWebhook(webhookInput(draft));
      }, { success: t("webhooks.created"), failure: t("webhooks.saveFailed") });
      if (result.created) setSecret(result.created.secret);
      if (done) reload();
      return done;
    },
    save: async (saved: Webhook, draft: WebhookDraft): Promise<boolean> => {
      const patch = webhookPatch(saved, draft);
      if (!patch) return true;
      const done = await run(() => updateWebhook(saved.id, patch), { success: t("webhooks.saved"), failure: t("webhooks.saveFailed") });
      if (done) reload();
      return done;
    },
    remove: async (id: string) => {
      if (await run(() => deleteWebhook(id), { success: t("webhooks.deleted"), failure: t("webhooks.deleteFailed") })) {
        setSelected(null);
        reload();
      }
    },
    regenerate: async (id: string) => {
      const result: { created?: CreatedWebhook } = {};
      await run(async () => {
        result.created = await regenerateWebhookSecret(id);
      }, { failure: t("webhooks.regenerateFailed") });
      if (result.created) setSecret(result.created.secret);
    },
    /** Sends a ping and tells how it went; the delivery shows in the list after */
    test: async (id: string) => {
      const done = await run(async () => {
        const delivery = await sendTestWebhook(id);
        if (delivery.status === "success") toast.success(t("webhooks.testOk", { status: delivery.httpStatus ?? "" }));
        else toast.danger(t("webhooks.testNotDelivered", { error: delivery.error ?? delivery.status }));
      }, { failure: t("webhooks.testFailed") });
      if (done) reload();
    },
  };
}
