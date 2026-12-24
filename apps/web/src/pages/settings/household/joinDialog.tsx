import type { ReceivedHouseholdInvite } from "@risu/shared/household";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { JoinExplanation } from "./joinExplanation";

interface JoinDialogProps {
  invite: Pick<ReceivedHouseholdInvite, "invitedBy" | "householdName"> & Partial<Pick<ReceivedHouseholdInvite, "memberCount">>;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  isPending: boolean;
}

/** Names what a household shares and asks to confirm before joining it. */
export const JoinDialog: FC<JoinDialogProps> = ({ invite, isOpen, onOpenChange, onConfirm, isPending }) => {
  const { t } = useTranslation(["household", "common"]);
  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("join.title", { inviter: invite.invitedBy, name: invite.householdName })}>
      <ResponsiveDialog.Body>
        <JoinExplanation invite={invite} />
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <ResponsiveDialog.Cancel onPress={() => onOpenChange(false)} />
        <Button variant="primary" isPending={isPending} onPress={onConfirm}>
          {t("join.confirm")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
