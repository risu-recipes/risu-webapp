import type { AdminSettings as AdminSettingsData } from "@risu/shared/instance";
import type { FC } from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { getAdminSettings } from "../../../api/admin";
import { ErrorState } from "../../../components/errorState/errorState";
import { FormLoading } from "../../../components/loading/formLoading";
import { SubPage } from "../../../components/subPage/subPage";
import { useAsync } from "../../../hooks/useAsync";
import { SettingsForm } from "./settingsForm";

/** `/admin/settings`: instance name, default language, registration, public content and the email status. */
export const AdminSettings: FC = () => {
  const { t } = useTranslation("admin");
  const { data, error, retry } = useAsync(getAdminSettings);
  // After a save the form starts from what the server answered
  const [saved, setSaved] = useState<AdminSettingsData | null>(null);
  const current = saved ?? data;

  if (error) return <ErrorState onRetry={retry} />;
  if (!current) {
    return (
      <SubPage title={t("settings.title")} backTo="/admin">
        <FormLoading fields={4} isCard={false} />
      </SubPage>
    );
  }
  return <SettingsForm saved={current} onSaved={setSaved} />;
};
