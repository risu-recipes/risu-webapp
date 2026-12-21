import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DeleteAccountDialog } from "./deleteAccountDialog";

/** The card at the bottom of the account page: delete the account (which asks for the password only when it has one). */
export const DangerZone: FC<{ hasPassword: boolean }> = ({ hasPassword }) => {
  const { t } = useTranslation("settings");
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Card className="danger-card gap-3">
        <p className="section-label text-danger">{t("account.danger")}</p>
        <h2 className="section-title">{t("account.deleteTitle")}</h2>
        <p className="hint">{t("account.deleteText")}</p>
        <Button variant="danger-soft" fullWidth onPress={() => setIsOpen(true)}>
          {t("account.deleteButton")}
        </Button>
      </Card>
      <DeleteAccountDialog isOpen={isOpen} onOpenChange={setIsOpen} hasPassword={hasPassword} />
    </>
  );
};
