import type { FC } from "react";
import type { BanDetails } from "../../../utils/auth/banDetails";
import { Button } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { AuthNotice } from "../../../components/authNotice/authNotice";
import { formatDate } from "../../../utils/admin/formatDate";

interface BannedNoticeProps {
  /** The reason and end date, which the server tells after the right password; without them the admin is the one to ask */
  ban?: BanDetails;
  /** Shows the form again, so someone else can sign in on a shared device */
  onBack?: () => void;
}

/** The account is suspended, with the reason and end date when the server told them. */
export const BannedNotice: FC<BannedNoticeProps> = ({ ban, onBack }) => {
  const { t } = useTranslation("auth");
  return (
    <>
      <AuthNotice status="danger" title={t("banned.title")}>
        {ban ? (
          <>
            <span className="block">{ban.reason ? t("banned.reason", { reason: ban.reason }) : t("banned.noReason")}</span>
            <span className="block">{ban.expiresAt ? t("banned.until", { date: formatDate(ban.expiresAt) }) : t("banned.noEnd")}</span>
          </>
        ) : (
          t("banned.text")
        )}
      </AuthNotice>
      {onBack && (
        <Button variant="secondary" fullWidth onPress={onBack}>
          {t("banned.back")}
        </Button>
      )}
    </>
  );
};
