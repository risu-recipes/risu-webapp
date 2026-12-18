import type { ApiKey } from "@risu/shared/apiKey";
import type { FC } from "react";
import { Card } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../../components/confirmDialog/confirmDialog";
import { ErrorState } from "../../../components/errorState/errorState";
import { SectionLoading } from "../../../components/loading/sectionLoading";
import { SubPage } from "../../../components/subPage/subPage";
import { useInstance } from "../../../hooks/useInstance";
import { integrationsOff } from "../../../utils/integrations/features";
import { FeatureOff } from "../featureOff/featureOff";
import { ApiKeyRow } from "./apiKeyRow";
import { CreatedSecret } from "./createdSecret";
import { CreateKeyForm } from "./createKeyForm";
import { useApiKeys } from "./useApiKeys";

const ApiKeysPage: FC = () => {
  const { t } = useTranslation("integrations");
  const { keys, error, retry, isPending, created, dismissCreated, create, revoke } = useApiKeys();
  const [now] = useState(() => new Date());
  const [revoking, setRevoking] = useState<ApiKey | null>(null);

  if (error) return <ErrorState onRetry={retry} />;

  return (
    <SubPage title={t("apiKeys.title")} backTo="/settings">
      <section className="flex flex-col gap-1">
        <h2 className="section-title">{t("apiKeys.title")}</h2>
        <p className="hint">{t("apiKeys.text")}</p>
      </section>

      {created && (
        <CreatedSecret
          title={t("apiKeys.createdTitle")}
          warning={t("apiKeys.createdWarning")}
          secret={created.secret}
          messages={{ copy: t("copy"), copied: t("copied"), copyFailed: t("copyFailed"), close: t("close") }}
          onDismiss={dismissCreated}
        />
      )}

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("apiKeys.yourKeys")}</p>
        {!keys ? (
          <SectionLoading />
        ) : keys.length === 0 ? (
          <p className="hint px-1">{t("apiKeys.empty")}</p>
        ) : (
          <Card className="list-card">
            <ul aria-label={t("apiKeys.yourKeys")}>
              {keys.map((key) => (
                <ApiKeyRow key={key.id} apiKey={key} now={now} isDisabled={isPending} onRevoke={() => setRevoking(key)} />
              ))}
            </ul>
          </Card>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("apiKeys.newKey")}</p>
        <CreateKeyForm isPending={isPending} onCreate={create} />
      </section>

      <p className="hint px-1">{t("apiKeys.footer")}</p>

      <ConfirmDialog
        isOpen={revoking !== null}
        onClose={() => setRevoking(null)}
        title={t("apiKeys.revokeTitle", { name: revoking?.name })}
        confirmLabel={t("apiKeys.revoke")}
        isPending={isPending}
        onConfirm={async () => {
          if (revoking) await revoke(revoking.id);
          setRevoking(null);
        }}
      >
        <p>{t("apiKeys.revokeText")}</p>
      </ConfirmDialog>
    </SubPage>
  );
};

/** `/settings/api-keys`: keys that let other apps act as the user, each shown once when made. */
export const ApiKeys: FC = () => {
  const { t } = useTranslation("integrations");
  const { instance } = useInstance();
  if (integrationsOff(instance).apiKeys) return <FeatureOff title={t("apiKeys.title")} text={t("apiKeys.text")} />;
  return <ApiKeysPage />;
};
