import type { AdminInvite } from "@risu/shared/admin";
import type { FC } from "react";
import { Chip } from "@heroui/react";
import { Link } from "lucide-react";
import { useTranslation } from "react-i18next";
import { RevokeButton } from "../../../components/revokeButton/revokeButton";
import { formatDate } from "../../../utils/admin/formatDate";
import { inviteDate } from "../../../utils/admin/inviteStatus";

interface InviteRowProps {
  invite: AdminInvite;
  isDisabled: boolean;
  onRevoke: () => void | Promise<void>;
}

const STATUS_COLOR = { open: "success", used: "default", expired: "warning", revoked: "danger" } as const;

/** One invite: who it is for, its status and date, and a revoke button while it is open. */
export const InviteRow: FC<InviteRowProps> = ({ invite, isDisabled, onRevoke }) => {
  const { t } = useTranslation("admin");
  const { kind, iso } = inviteDate(invite);
  return (
    <div className="list-row px-4 py-3">
      <Link className="text-muted size-4 shrink-0" aria-hidden />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="row-title truncate">{invite.email ?? t("invites.noEmail")}</span>
        <span className="hint">{t(`invites.${kind}`, { date: formatDate(iso) })}</span>
      </span>
      <Chip size="sm" color={STATUS_COLOR[invite.status]} variant="soft">
        {t(`invites.status.${invite.status}`)}
      </Chip>
      {invite.status === "open" && (
        <RevokeButton label={t("invites.revoke")} title={t("invites.revokeTitle")} text={t("invites.revokeText")} isDisabled={isDisabled} onRevoke={onRevoke} />
      )}
    </div>
  );
};
