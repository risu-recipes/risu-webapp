import type { FC } from "react";
import { Button, Card, ListBox, toast } from "@heroui/react";
import { Copy } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { listLinkedAccounts } from "../../../api/auth";
import { InlineLoading } from "../../../components/loading/inlineLoading";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";
import { SubPage } from "../../../components/subPage/subPage";
import { useAsync } from "../../../hooks/useAsync";
import { hasPassword } from "../../../utils/auth/linkedAccounts";
import { copyAiInstructions } from "../../../utils/recipeUtils/aiInstructions";
import { DeleteAccountDialog } from "./deleteAccountDialog";
import { ExportCard } from "./exportCard";

/** `/settings/data`: export the own recipes, delete the account. */
export const Data: FC = () => {
  const { t } = useTranslation(["settings", "common"]);
  // Deleting asks for the password only when the account has one, so the button waits for the linked accounts
  const { data: accounts, error, retry } = useAsync(listLinkedAccounts);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const handleCopyInstructions = async () => {
    try {
      await copyAiInstructions();
      toast.success(t("data.copied"));
    } catch {
      toast.danger(t("data.copyFailed"));
    }
  };

  return (
    <SubPage title={t("data.title")} backTo="/settings">
      <div className="flex flex-col gap-1 px-1">
        <h2 className="page-title">{t("data.heading")}</h2>
        <p className="hint">{t("data.intro")}</p>
      </div>
      <ExportCard />
      <Card className="list-card">
        <ListBox aria-label={t("data.copyInstructions")}>
          <SettingsRow id="copy-instructions" icon={<Copy />} title={t("data.copyInstructions")} description={t("data.copyInstructionsDescription")} onPress={() => void handleCopyInstructions()} />
        </ListBox>
      </Card>
      <Card className="danger-card gap-3">
        <p className="section-label text-danger">{t("data.danger")}</p>
        <h2 className="section-title">{t("data.deleteTitle")}</h2>
        <p className="hint">{t("data.deleteText")}</p>
        {accounts ? (
          <Button variant="danger-soft" fullWidth onPress={() => setIsDeleteOpen(true)}>
            {t("data.deleteButton")}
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
