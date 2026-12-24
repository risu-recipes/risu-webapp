import type { FC } from "react";
import type { LinkedAccount } from "../../../../api/auth";
import { Card, toast } from "@heroui/react";
import { KeyRound, LogIn } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { linkProvider, unlinkProvider } from "../../../../api/auth";
import { AsyncButton } from "../../../../components/asyncButton/asyncButton";
import { useInstance } from "../../../../hooks/useInstance";
import { useToastAction } from "../../../../hooks/useToastAction";
import {
  canUnlink,
  hasPassword,
  providerRows,
} from "../../../../utils/auth/linkedAccounts";
import { PasswordPromptDialog } from "../passwordPromptDialog/passwordPromptDialog";

interface LinkedAccountsProps {
  accounts: LinkedAccount[];
  /** Called after an account was unlinked, to load the list again */
  onChanged: () => void;
}

/** The ways to log in: the password, and each provider of the instance with a link or unlink button. */
export const LinkedAccounts: FC<LinkedAccountsProps> = ({
  accounts,
  onChanged,
}) => {
  const { t } = useTranslation("settings");
  const { instance } = useInstance();
  const { isPending, run } = useToastAction();
  const rows = providerRows(accounts, instance?.oidcProviders ?? []);
  const withPassword = hasPassword(accounts);
  // With a password, unlinking asks for it first
  const [confirming, setConfirming] = useState<string | null>(null);

  if (rows.length === 0) return null;

  const unlink = async (accountId: string) => {
    if (withPassword) {
      setConfirming(accountId);
    } else if (
      await run(() => unlinkProvider(accountId), {
        success: t("linked.unlinked"),
        failure: t("linked.unlinkFailed"),
      })
    ) {
      onChanged();
    }
  };

  const unlinkWithPassword = async (currentPassword: string) => {
    await unlinkProvider(confirming!, currentPassword);
    toast.success(t("linked.unlinked"));
    onChanged();
  };

  return (
    <div className="flex flex-col gap-2">
      <Card className="list-card">
        {withPassword && (
          <div className="list-row px-4 py-3">
            <KeyRound className="text-muted size-4" aria-hidden />
            <span className="row-title">{t("linked.password")}</span>
          </div>
        )}
        {rows.map(({ id, name, account }) => {
          const mayUnlink =
            account !== null &&
            instance !== null &&
            canUnlink(accounts, account.id, instance);
          return (
            <div key={id} className="list-row px-4 py-3">
              <LogIn className="text-muted size-4" aria-hidden />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="row-title truncate">{name}</span>
                <span className="hint">
                  {account
                    ? mayUnlink
                      ? t("linked.linked")
                      : t("linked.onlyWay")
                    : t("linked.notLinked")}
                </span>
              </span>
              {account ? (
                <AsyncButton
                  size="sm"
                  variant="outline"
                  isDisabled={!mayUnlink || isPending}
                  aria-label={t("linked.unlinkNamed", { name })}
                  onPress={() => unlink(account.id)}
                >
                  {t("linked.unlink")}
                </AsyncButton>
              ) : (
                <AsyncButton
                  size="sm"
                  variant="secondary"
                  isDisabled={isPending}
                  aria-label={t("linked.linkNamed", { name })}
                  onPress={() =>
                    run(() => linkProvider(id), {
                      failure: t("linked.linkFailed"),
                    })}
                >
                  {t("linked.link")}
                </AsyncButton>
              )}
            </div>
          );
        })}
      </Card>
      <PasswordPromptDialog
        isOpen={confirming !== null}
        onOpenChange={(open) => !open && setConfirming(null)}
        title={t("linked.unlinkTitle")}
        text={t("linked.unlinkText")}
        submitLabel={t("linked.unlink")}
        formId="unlink-provider"
        onConfirm={unlinkWithPassword}
      />
    </div>
  );
};
