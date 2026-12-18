import type { FC } from "react";
import type { LinkedAccount } from "../../../../api/auth";
import { Button, Card } from "@heroui/react";
import { KeyRound, LogIn } from "lucide-react";
import { useTranslation } from "react-i18next";
import { linkProvider, unlinkProvider } from "../../../../api/auth";
import { useInstance } from "../../../../hooks/useInstance";
import { useToastAction } from "../../../../hooks/useToastAction";
import { canUnlink, hasPassword, providerRows } from "../../../../utils/auth/linkedAccounts";

interface LinkedAccountsProps {
  accounts: LinkedAccount[];
  /** Called after an account was unlinked, to load the list again */
  onChanged: () => void;
}

/** The ways to log in: the password, and each provider of the instance with a link or unlink button. */
export const LinkedAccounts: FC<LinkedAccountsProps> = ({ accounts, onChanged }) => {
  const { t } = useTranslation("settings");
  const { instance } = useInstance();
  const { isPending, run } = useToastAction();
  const rows = providerRows(accounts, instance?.oidcProviders ?? []);
  const withPassword = hasPassword(accounts);
  const mayUnlink = canUnlink(accounts);

  if (rows.length === 0) return null;

  const unlink = async (accountId: string) => {
    if (await run(() => unlinkProvider(accountId), { success: t("linked.unlinked"), failure: t("linked.unlinkFailed") })) onChanged();
  };

  return (
    <section className="flex flex-col gap-2">
      <p className="section-label px-1">{t("security.linked")}</p>
      <Card className="list-card">
        {withPassword && (
          <div className="list-row px-4 py-3">
            <KeyRound className="text-muted size-4" aria-hidden />
            <span className="row-title">{t("linked.password")}</span>
          </div>
        )}
        {rows.map(({ id, name, account }) => (
          <div key={id} className="list-row px-4 py-3">
            <LogIn className="text-muted size-4" aria-hidden />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="row-title truncate">{name}</span>
              <span className="hint">{account ? (mayUnlink ? t("linked.linked") : t("linked.onlyWay")) : t("linked.notLinked")}</span>
            </span>
            {account ? (
              <Button size="sm" variant="outline" isDisabled={!mayUnlink || isPending} aria-label={t("linked.unlinkNamed", { name })} onPress={() => void unlink(account.id)}>
                {t("linked.unlink")}
              </Button>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                isDisabled={isPending}
                aria-label={t("linked.linkNamed", { name })}
                onPress={() => void run(() => linkProvider(id), { failure: t("linked.linkFailed") })}
              >
                {t("linked.link")}
              </Button>
            )}
          </div>
        ))}
      </Card>
    </section>
  );
};
