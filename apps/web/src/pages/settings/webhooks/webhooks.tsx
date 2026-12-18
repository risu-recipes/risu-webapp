import type { FC } from "react";
import type { WebhookAction } from "./webhookConfirm";
import { Button } from "@heroui/react";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ErrorState } from "../../../components/errorState/errorState";
import { SectionLoading } from "../../../components/loading/sectionLoading";
import { SubPage } from "../../../components/subPage/subPage";
import { useInstance } from "../../../hooks/useInstance";
import { integrationsOff } from "../../../utils/integrations/features";
import { CreatedSecret } from "../apiKeys/createdSecret";
import { FeatureOff } from "../featureOff/featureOff";
import { DeliveryList } from "./deliveryList";
import { useWebhooks } from "./useWebhooks";
import { WebhookCard } from "./webhookCard";
import { WebhookConfirm } from "./webhookConfirm";
import { WebhookForm } from "./webhookForm";

const noop = () => {};

const WebhooksPage: FC = () => {
  const { t } = useTranslation("integrations");
  const hooks = useWebhooks();
  const [now] = useState(() => new Date());
  const [confirming, setConfirming] = useState<WebhookAction | null>(null);
  const { webhooks, selected, detail } = hooks;

  if (hooks.error) return <ErrorState onRetry={hooks.retry} />;

  return (
    <SubPage title={t("webhooks.title")} backTo="/settings">
      <section className="flex flex-col gap-1">
        <h2 className="section-title">{t("webhooks.title")}</h2>
        <p className="hint">{t("webhooks.text")}</p>
      </section>

      {hooks.secret && (
        <CreatedSecret
          title={t("webhooks.secretTitle")}
          warning={t("webhooks.secretWarning")}
          secret={hooks.secret}
          messages={{ copy: t("copy"), copied: t("copied"), copyFailed: t("copyFailed"), close: t("close") }}
          onDismiss={hooks.dismissSecret}
        />
      )}

      {!webhooks ? (
        <SectionLoading />
      ) : (
        <ul aria-label={t("webhooks.title")} className="flex flex-col gap-2">
          {webhooks.map((webhook) => (
            <WebhookCard key={webhook.id} webhook={webhook} now={now} isSelected={selected === webhook.id} onSelect={() => hooks.select(selected === webhook.id ? null : webhook.id)} />
          ))}
        </ul>
      )}
      {webhooks?.length === 0 && selected !== "new" && <p className="hint px-1">{t("webhooks.empty")}</p>}

      {selected !== "new" && (
        <Button variant="secondary" fullWidth onPress={() => hooks.select("new")}>
          <Plus />
          {t("webhooks.add")}
        </Button>
      )}

      {selected === "new" && (
        <section className="flex flex-col gap-2">
          <p className="section-label px-1">{t("webhooks.newTitle")}</p>
          <WebhookForm key="new" isPending={hooks.isPending} onSave={hooks.create} onTest={noop} onRegenerate={noop} onDelete={noop} onCancel={() => hooks.select(null)} />
        </section>
      )}

      {selected && selected !== "new" && detail && (
        <>
          <section className="flex flex-col gap-2">
            <p className="section-label px-1">{t("webhooks.editTitle")}</p>
            <WebhookForm
              key={`${detail.webhook.id}:${detail.webhook.active}:${detail.webhook.url}`}
              webhook={detail.webhook}
              isPending={hooks.isPending}
              onSave={(draft) => hooks.save(detail.webhook, draft)}
              onTest={() => void hooks.test(detail.webhook.id)}
              onRegenerate={() => setConfirming("regenerate")}
              onDelete={() => setConfirming("delete")}
              onCancel={noop}
            />
          </section>
          <section className="flex flex-col gap-2">
            <p className="section-label px-1">{t("webhooks.deliveries.title")}</p>
            <DeliveryList deliveries={detail.deliveries} now={now} />
          </section>
          <WebhookConfirm
            action={confirming}
            url={detail.webhook.url}
            isPending={hooks.isPending}
            onClose={() => setConfirming(null)}
            onConfirm={(action) => (action === "delete" ? hooks.remove(detail.webhook.id) : hooks.regenerate(detail.webhook.id))}
          />
        </>
      )}
    </SubPage>
  );
};

/** `/settings/webhooks`: where the server sends a signed request when something changes. */
export const Webhooks: FC = () => {
  const { t } = useTranslation("integrations");
  const { instance } = useInstance();
  if (integrationsOff(instance).webhooks) return <FeatureOff title={t("webhooks.title")} text={t("webhooks.text")} />;
  return <WebhooksPage />;
};
