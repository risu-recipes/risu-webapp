import type { ApiKey } from "@risu/shared/apiKey";
import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../../components/confirmDialog/confirmDialog";
import { ErrorState } from "../../../components/errorState/errorState";
import { RowsLoading } from "../../../components/loading/rowsLoading";
import { SubPage } from "../../../components/subPage/subPage";
import { useInstance } from "../../../hooks/useInstance";
import { integrationsOff } from "../../../utils/integrations/features";
import { FeatureOff } from "../featureOff/featureOff";
import { ApiKeyRow } from "./apiKeyRow";
import { CreateKeySheet } from "./createKeySheet";
import { useApiKeys } from "./useApiKeys";

const ApiKeysPage: FC = () => {
  const { t } = useTranslation("integrations");
  const { keys, error, retry, isPending, created, dismissCreated, create, revoke } = useApiKeys();
  const [now] = useState(() => new Date());
  const [adding, setAdding] = useState(false);
  const [revoking, setRevoking] = useState<ApiKey | null>(null);

  if (error) return <ErrorState onRetry={retry} />;

  return (
    <SubPage title={t("apiKeys.title")} backTo="/settings">
      <section className="flex flex-col gap-1">
        <h2 className="section-title">{t("apiKeys.title")}</h2>
        <p className="hint">{t("apiKeys.text")}</p>
      </section>

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("apiKeys.yourKeys")}</p>
        {!keys ? (
          <RowsLoading lines={3} trailing="button" />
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

      <Button variant="secondary" fullWidth onPress={() => setAdding(true)}>
        <Plus />
        {t("apiKeys.add")}
      </Button>

      <p className="hint px-1">{t("apiKeys.footer")}</p>

      {adding && (
        <CreateKeySheet
          isPending={isPending}
          created={created}
          onCreate={create}
          onClose={() => {
            dismissCreated();
            setAdding(false);
          }}
        />
      )}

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
