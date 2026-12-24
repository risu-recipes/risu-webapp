import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { RowsLoading } from "@/components/loading/rowsLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { useOidcErrorToast } from "@/hooks/auth/useOidcErrorToast";
import { linkErrorMessage } from "../linkErrorKey";
import { useLinkedAccounts } from "../useLinkedAccounts";
import { LinkedAccounts } from "./linkedAccounts";

/** `/settings/account/linked`: the ways to log in, with a link or unlink for each provider. A provider sends the person back here. */
export const LinkedSignIns: FC = () => {
  const { t } = useTranslation("settings");
  const { accounts, error, retry, reload } = useLinkedAccounts();
  useOidcErrorToast(linkErrorMessage);

  if (error) return <ErrorState onRetry={retry} />;

  return (
    <SubPage title={t("security.linked")} backTo="/settings/account">
      {accounts ? <LinkedAccounts accounts={accounts} onChanged={reload} /> : <RowsLoading lead="small-icon" lines={1} trailing="button" count={3} />}
    </SubPage>
  );
};
