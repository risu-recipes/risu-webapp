import type { AdminAi as AdminAiData } from "@risu/shared/ai";
import type { FC } from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { getAdminAi } from "@/api/ai";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { FormLoading } from "@/components/loading/formLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { useAsync } from "@/hooks/useAsync";
import { AiSettingsForm } from "./aiSettingsForm";

export const AdminAi: FC = () => {
  const { t } = useTranslation("ai");
  const { data, error, retry } = useAsync(getAdminAi);
  // After a save the form starts from what the server answered
  const [saved, setSaved] = useState<AdminAiData | null>(null);
  const current = saved ?? data;

  if (error) return <ErrorState onRetry={retry} />;
  if (!current) {
    return (
      <SubPage title={t("admin.title")} backTo="/admin">
        <FormLoading fields={3} isCard={false} />
      </SubPage>
    );
  }
  return <AiSettingsForm saved={current} onSaved={setSaved} />;
};
