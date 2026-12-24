import type { HouseholdInvitee } from "@risu/shared/household";
import type { FC } from "react";
import { Button, Chip } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { UserAvatar } from "@/components/badges/userAvatar/userAvatar";

interface InviteeRowProps {
  invitee: HouseholdInvitee;
  /** This person is being invited, by the button or with Enter */
  isPending: boolean;
  isDisabled: boolean;
  onInvite: () => void;
}

/** A person the search found, with the button to invite them, or why they cannot be invited. */
export const InviteeRow: FC<InviteeRowProps> = ({ invitee, isPending, isDisabled, onInvite }) => {
  const { t } = useTranslation(["household", "common"]);
  return (
    <li className="list-row px-3 py-2">
      <UserAvatar image={invitee.avatarUrl} name={invitee.displayName} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="row-title truncate">{invitee.displayName}</span>
        <span className="hint truncate">{t("common:handle", { username: invitee.username })}</span>
      </span>
      {invitee.status === "invitable" ? (
        <Button size="sm" variant="primary" isPending={isPending} isDisabled={isDisabled && !isPending} aria-label={t("invite.inviteUser", { name: invitee.displayName })} onPress={onInvite}>
          {t("invite.submit")}
        </Button>
      ) : (
        <Chip size="sm">
          {invitee.status === "member" ? t("invite.alreadyMember") : t("invite.alreadyInvited")}
        </Chip>
      )}
    </li>
  );
};
