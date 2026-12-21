import type { AdminUser } from "@risu/shared/admin";
import type { FC } from "react";
import { Button, buttonVariants } from "@heroui/react";
import { shownName } from "@risu/shared/user";
import { LogOut, SearchX, ShieldCheck, Trash2 } from "lucide-react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { getUser } from "../../../../api/admin";
import { isApiRequestError } from "../../../../api/client";
import { ConfirmDialog } from "../../../../components/confirmDialog/confirmDialog";
import { DeleteDialog } from "../../../../components/deleteDialog/deleteDialog";
import { PageState } from "../../../../components/pageState/pageState";
import { SectionError } from "../../../../components/sectionError/sectionError";
import { SegmentedControl } from "../../../../components/segmentedControl/segmentedControl";
import { SubPage } from "../../../../components/subPage/subPage";
import { UserAvatar } from "../../../../components/userAvatar/userAvatar";
import { useAuth } from "../../../../contexts/authContext";
import { useAsync } from "../../../../hooks/useAsync";
import { useBack } from "../../../../hooks/useBack";
import { useInstance } from "../../../../hooks/useInstance";
import { formatDate } from "../../../../utils/admin/formatDate";
import { BanSection } from "./banSection";
import { ResetLinkSection } from "./resetLinkSection";
import { TwoFactorSection } from "./twoFactorSection";
import { UserLoading } from "./userLoading";
import { UserSection } from "./userSection";
import { useUserActions } from "./useUserActions";
import { VerifyEmailSection } from "./verifyEmailSection";

const LIST_PATH = "/admin/users";

/** The confirmations that open over the page (suspending asks inside its own section). */
type Confirming = "logOut" | "twoFactor" | "delete";

/** Avatar, name, handle and email, join date and recipe count. */
const Profile: FC<{ user: AdminUser }> = ({ user }) => {
  const { t } = useTranslation(["admin", "common"]);
  return (
    <div className="flex items-center gap-4">
      <UserAvatar name={shownName(user)} size="lg" className="size-14 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h2 className="section-title truncate">{shownName(user)}</h2>
        <span className="hint truncate">{t("common:handle", { username: user.username })} · {user.email}</span>
        <span className="hint">{t("userPage.joined", { date: formatDate(user.createdAt) })}</span>
        <span className="hint">{t("users.recipes", { count: user.recipeCount })}</span>
      </div>
    </div>
  );
};

/** `/admin/users/:id`: everything an admin can do to one user. */
export const UserPage: FC = () => {
  const { t } = useTranslation("admin");
  const { id = "" } = useParams();
  const { user: me } = useAuth();
  const { instance } = useInstance();
  // Back to the list entry the admin came from, so its search and page stay and no second list entry piles up
  const back = useBack(LIST_PATH);
  const [version, setVersion] = useState(0);
  const load = useCallback(() => getUser(id), [id]);
  const { data: user, error, retry } = useAsync(load, version);
  const [confirming, setConfirming] = useState<Confirming | null>(null);

  if (error) {
    return (
      <SubPage title={t("userPage.pageTitle")} backTo={LIST_PATH}>
        {isApiRequestError(error) && error.status === 404 ? (
          <PageState
            icon={SearchX}
            title={t("userPage.notFoundTitle")}
            actions={<Link to={LIST_PATH} className={buttonVariants({ variant: "primary" })}>{t("userPage.backToList")}</Link>}
          >
            {t("userPage.notFoundText")}
          </PageState>
        ) : (
          <SectionError onRetry={retry} />
        )}
      </SubPage>
    );
  }

  return (
    <SubPage title={t("userPage.pageTitle")} backTo={LIST_PATH}>
      {!user ? (
        <UserLoading />
      ) : (
        <UserDetails
          // A fresh page for another user: no typed reason or reset link of the one before
          key={user.id}
          user={user}
          isSelf={user.id === me?.id}
          canResetPassword={instance?.passwordLogin !== false}
          emailEnabled={instance?.emailEnabled === true}
          confirming={confirming}
          setConfirming={setConfirming}
          onChanged={() => setVersion((count) => count + 1)}
          onDeleted={back}
        />
      )}
    </SubPage>
  );
};

interface UserDetailsProps {
  user: AdminUser;
  /** The signed-in admin's own account: it cannot be suspended, deleted or logged out everywhere, and keeps its role */
  isSelf: boolean;
  canResetPassword: boolean;
  emailEnabled: boolean;
  confirming: Confirming | null;
  setConfirming: (confirming: Confirming | null) => void;
  onChanged: () => void;
  onDeleted: () => void;
}

const UserDetails: FC<UserDetailsProps> = ({ user, isSelf, canResetPassword, emailEnabled, confirming, setConfirming, onChanged, onDeleted }) => {
  const { t } = useTranslation(["admin", "common"]);
  const actions = useUserActions(user, { onChanged, onDeleted });
  const name = shownName(user);

  /** Runs the confirmed action and closes its dialog. */
  const confirm = async (action: () => Promise<unknown>) => {
    await action();
    setConfirming(null);
  };

  return (
    <>
      <Profile user={user} />

      <UserSection icon={ShieldCheck} title={t("userPage.role")}>
        <SegmentedControl
          label={t("userPage.role")}
          options={[{ id: "user", label: t("userPage.makeUser") }, { id: "admin", label: t("userPage.makeAdmin") }]}
          value={user.role}
          isDisabled={actions.isPending || isSelf}
          onChange={(role) => void actions.changeRole(role)}
        />
        {isSelf && <p className="hint">{t("userPage.ownAccount")}</p>}
      </UserSection>

      {!user.emailVerified && <VerifyEmailSection isPending={actions.isPending} onVerify={() => void actions.markEmailVerified()} />}

      {!isSelf && user.twoFactorEnabled && <TwoFactorSection name={name} isPending={actions.isPending} onAskTurnOff={() => setConfirming("twoFactor")} />}

      {canResetPassword && (
        <ResetLinkSection name={name} link={actions.resetLink} emailEnabled={emailEnabled} isPending={actions.isPending} onCreate={() => void actions.makeResetLink()} />
      )}

      {!isSelf && <BanSection user={user} isPending={actions.isPending} onBan={actions.ban} onUnban={() => void actions.unban()} />}

      {/* Ending your own sessions belongs to the account page, where the current one is kept */}
      {!isSelf && (
        <div className="flex flex-col gap-1">
          <Button variant="danger-soft" fullWidth isDisabled={actions.isPending} onPress={() => setConfirming("logOut")}>
            <LogOut />
            {t("userPage.logOutEverywhere")}
          </Button>
          <p className="hint px-1">{t("userPage.logOutEverywhereText", { name })}</p>
        </div>
      )}

      {!isSelf && (
        <UserSection icon={Trash2} title={t("userPage.deleteTitle")} tone="danger">
          <p className="hint">{t("userPage.deleteText", { name })}</p>
          <Button variant="danger-soft" isDisabled={actions.isPending} onPress={() => setConfirming("delete")}>
            {t("userPage.deleteButton", { name })}
          </Button>
        </UserSection>
      )}

      <ConfirmDialog
        isOpen={confirming === "logOut"}
        onClose={() => setConfirming(null)}
        title={t("userPage.logOutConfirmTitle", { name })}
        confirmLabel={t("userPage.logOutEverywhere")}
        isPending={actions.isPending}
        onConfirm={() => confirm(actions.logOutEverywhere)}
      >
        <p>{t("userPage.logOutEverywhereText", { name })}</p>
      </ConfirmDialog>

      <ConfirmDialog
        isOpen={confirming === "twoFactor"}
        onClose={() => setConfirming(null)}
        title={t("userPage.twoFactorConfirmTitle", { name })}
        confirmLabel={t("userPage.twoFactorTurnOff")}
        isPending={actions.isPending}
        onConfirm={() => confirm(actions.turnOffTwoFactor)}
      >
        <p>{t("userPage.twoFactorConfirmText", { name })}</p>
      </ConfirmDialog>

      <DeleteDialog
        isOpen={confirming === "delete"}
        onClose={() => setConfirming(null)}
        onDelete={async () => {
          await actions.remove();
        }}
        input={user.email}
        title={t("userPage.deleteConfirm", { name })}
        description={t("userPage.deleteText", { name })}
      />
    </>
  );
};
