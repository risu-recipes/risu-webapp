import type { HouseholdInvite } from "@risu/shared/household";
import type { FC } from "react";
import { Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { RevokeButton } from "../../../components/revokeButton/revokeButton";
import { formatRelativeTime } from "../../../utils/formatRelativeTime";
import { daysLeft } from "../../../utils/household/inviteExpiry";

interface PendingInvitesProps {
  invites: HouseholdInvite[];
  isDisabled: boolean;
  onRevoke: (id: string) => void | Promise<void>;
}

/** Invites nobody used yet: who each is for, when it was sent and expires, and a button to cancel it. */
export const PendingInvites: FC<PendingInvitesProps> = ({ invites, isDisabled, onRevoke }) => {
  const { t } = useTranslation("household");
  return (
    <section className="flex flex-col gap-2">
      <p className="section-label px-1">{t("invite.pending")}</p>
      <Card className="list-card">
        <ul>
          {invites.map((invite) => (
            <li key={invite.id} className="list-row py-2 ps-4 pe-2">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="row-title truncate">{invite.targetUser?.displayName ?? invite.targetEmail ?? t("invite.forLink")}</span>
                <span className="hint">{t("invite.sentAndExpires", { ago: formatRelativeTime(invite.createdAt), count: daysLeft(invite.expiresAt) })}</span>
              </span>
              <RevokeButton label={t("invite.revoke")} title={t("invite.revokeTitle")} text={t("invite.revokeText")} isDisabled={isDisabled} onRevoke={() => onRevoke(invite.id)} />
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
};
