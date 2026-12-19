import type { FC } from "react";
import type { WebhookAction } from "./webhookConfirm";
import { Button } from "@heroui/react";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ErrorState } from "../../../components/errorState/errorState";
import { CardsLoading } from "../../../components/loading/cardsLoading";
import { SubPage } from "../../../components/subPage/subPage";
import { useInstance } from "../../../hooks/useInstance";
import { integrationsOff } from "../../../utils/integrations/features";
import { FeatureOff } from "../featureOff/featureOff";
import { useWebhooks } from "./useWebhooks";
import { WebhookCard } from "./webhookCard";
import { WebhookConfirm } from "./webhookConfirm";
import { WebhookSheet } from "./webhookSheet";

const WebhooksPage: FC = () => {
  const { t } = useTranslation("integrations");
  const hooks = useWebhooks();
  const [now] = useState(() => new Date());
  const [adding, setAdding] = useState(false);
  const [confirming, setConfirming] = useState<WebhookAction | null>(null);
  const { webhooks, selected, detail } = hooks;
  const webhook = webhooks?.find((item) => item.id === selected);
  const close = () => {
    hooks.dismissSecret();
    hooks.select(null);
    setAdding(false);
  };

  if (hooks.error) return <ErrorState onRetry={hooks.retry} />;

  return (
    <SubPage title={t("webhooks.title")} backTo="/settings">
      <section className="flex flex-col gap-1">
        <h2 className="section-title">{t("webhooks.title")}</h2>
        <p className="hint">{t("webhooks.text")}</p>
      </section>

      {!webhooks ? (
        <CardsLoading variant="webhook" />
      ) : (
        <ul aria-label={t("webhooks.title")} className="flex flex-col gap-2">
          {webhooks.map((item) => (
            <WebhookCard key={item.id} webhook={item} now={now} onOpen={() => hooks.select(item.id)} />
          ))}
        </ul>
      )}
      {webhooks?.length === 0 && <p className="hint px-1">{t("webhooks.empty")}</p>}

      <Button variant="secondary" fullWidth onPress={() => setAdding(true)}>
        <Plus />
        {t("webhooks.add")}
      </Button>

      {(adding || webhook || hooks.secret) && (
        <WebhookSheet
          key={webhook?.id ?? "new"}
          webhook={webhook}
          deliveries={detail?.webhook.id === webhook?.id ? detail?.deliveries : undefined}
          now={now}
          isPending={hooks.isPending}
          secret={hooks.secret}
          onSubmit={async (draft) => {
            const done = webhook ? await hooks.save(webhook, draft) : await hooks.create(draft);
            if (done && webhook) close();
            return done;
          }}
          onTest={() => webhook && void hooks.test(webhook.id)}
          onRegenerate={() => setConfirming("regenerate")}
          onDelete={() => setConfirming("delete")}
          onClose={close}
        />
      )}
      {webhook && (
        <WebhookConfirm
          action={confirming}
          url={webhook.url}
          isPending={hooks.isPending}
          onClose={() => setConfirming(null)}
          onConfirm={(action) => (action === "delete" ? hooks.remove(webhook.id) : hooks.regenerate(webhook.id))}
        />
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
