import type { ReceivedHouseholdInvite } from "@risu/shared/household";
import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { UserAvatar } from "../../../components/userAvatar/userAvatar";
import { JoinDialog } from "./joinDialog";
import { useHouseholdActions } from "./useHouseholdActions";

interface ReceivedInviteCardProps {
  invite: ReceivedHouseholdInvite;
  onChanged: () => void;
}

/** An invitation to a household: accepting asks for confirmation first, declining does not. */
export const ReceivedInviteCard: FC<ReceivedInviteCardProps> = ({ invite, onChanged }) => {
  const { t } = useTranslation("household");
  const [isConfirming, setIsConfirming] = useState(false);
  const actions = useHouseholdActions(onChanged);
  return (
    <Card className="border-accent gap-3 border" role="region" aria-label={t("none.invitedBy", { inviter: invite.invitedBy, name: invite.householdName })}>
      <div className="flex items-center gap-3">
        <UserAvatar name={invite.invitedBy} />
        <p className="font-medium">{t("none.invitedBy", { inviter: invite.invitedBy, name: invite.householdName })}</p>
      </div>
      <div className="flex gap-2.5">
        <Button variant="primary" className="flex-1" isDisabled={actions.isPending} onPress={() => setIsConfirming(true)}>
          {t("none.accept")}
        </Button>
        <Button variant="secondary" className="flex-1" isPending={actions.isPending} onPress={() => void actions.decline(invite.id)}>
          {t("none.decline")}
        </Button>
      </div>
      <JoinDialog
        invite={invite}
        isOpen={isConfirming}
        onOpenChange={setIsConfirming}
        isPending={actions.isPending}
        onConfirm={() => void actions.accept(invite.id, invite.householdName).then((done) => done && setIsConfirming(false))}
      />
    </Card>
  );
};
