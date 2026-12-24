import type { UserProfile } from "@risu/shared/user";
import type { FC } from "react";
import { useOverlayState } from "@heroui/react";
import { Flag } from "lucide-react";
import { useTranslation } from "react-i18next";
import { MenuSheet } from "@/components/dialogs/menuSheet/menuSheet";
import { ReportSheet } from "@/components/dialogs/reportSheet/reportSheet";

/** The ⋯ on somebody else's profile */
export const ProfileMenu: FC<{ profile: UserProfile }> = ({ profile }) => {
  const { t } = useTranslation("userProfile");
  const reportSheet = useOverlayState();
  return (
    <>
      <MenuSheet
        label={t("options")}
        items={[{ id: "report", title: t("report"), icon: <Flag />, isDanger: true, onPress: reportSheet.open }]}
      />
      <ReportSheet
        targetId={profile.id}
        targetType="user"
        title={profile.displayName}
        ownerName={profile.displayName}
        isOpen={reportSheet.isOpen}
        onOpenChange={reportSheet.setOpen}
      />
    </>
  );
};
