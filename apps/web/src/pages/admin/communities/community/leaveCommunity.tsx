import type { AdminCommunity } from "@risu/shared/community";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { LogOut } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/components/dialogs/confirmDialog/confirmDialog";

interface LeaveCommunityProps {
  community: AdminCommunity;
  isPending: boolean;
  onLeave: (community: AdminCommunity, nextAdmin: string | undefined) => void;
}

/** The button to leave, with what it means: who becomes the admin, or that the community is gone with its last server. */
export const LeaveCommunity: FC<LeaveCommunityProps> = ({ community, isPending, onLeave }) => {
  const { t } = useTranslation("communities");
  const [isOpen, setIsOpen] = useState(false);
  // The others come by the day they joined
  const next = community.members.find((member) => !member.isSelf);
  const nextAdmin = community.isAdmin ? next?.name : undefined;
  return (
    <>
      <Button variant="danger-soft" fullWidth onPress={() => setIsOpen(true)}>
        <LogOut />
        {t("leave.button")}
      </Button>
      <ConfirmDialog
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={t("leave.title", { name: community.name })}
        confirmLabel={t("leave.confirm")}
        isPending={isPending}
        onConfirm={() => onLeave(community, nextAdmin)}
      >
        <p>{t(next ? "leave.text" : "leave.last")}</p>
        {nextAdmin && <p>{t("leave.nextAdmin", { name: nextAdmin })}</p>}
      </ConfirmDialog>
    </>
  );
};
