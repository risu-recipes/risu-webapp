import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { listLinkedAccounts } from "../../../api/auth";
import { InlineLoading } from "../../../components/loading/inlineLoading";
import { SubPage } from "../../../components/subPage/subPage";
import { useAsync } from "../../../hooks/useAsync";
import { hasPassword } from "../../../utils/auth/linkedAccounts";
import { DeleteAccountDialog } from "./deleteAccountDialog";

/** `/settings/account`: delete the account. */
export const Account: FC = () => {
  const { t } = useTranslation(["settings", "common"]);
  // Deleting asks for the password only when the account has one, so the button waits for the linked accounts
  const { data: accounts, error, retry } = useAsync(listLinkedAccounts);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  return (
    <SubPage title={t("account.title")} backTo="/settings">
      <Card className="danger-card gap-3">
        <p className="section-label text-danger">{t("account.danger")}</p>
        <h2 className="section-title">{t("account.deleteTitle")}</h2>
        <p className="hint">{t("account.deleteText")}</p>
        {accounts ? (
          <Button variant="danger-soft" fullWidth onPress={() => setIsDeleteOpen(true)}>
            {t("account.deleteButton")}
          </Button>
        ) : error ? (
          <>
            <p className="hint">{t("security.loadFailed")}</p>
            <Button variant="secondary" fullWidth onPress={retry}>
              {t("common:actions.tryAgain")}
            </Button>
          </>
        ) : (
          <div className="flex h-10 items-center justify-center">
            <InlineLoading />
          </div>
        )}
      </Card>
      {accounts && <DeleteAccountDialog isOpen={isDeleteOpen} onOpenChange={setIsDeleteOpen} hasPassword={hasPassword(accounts)} />}
    </SubPage>
  );
};
