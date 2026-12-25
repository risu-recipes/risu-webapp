import type { CommunityInvite } from "@risu/shared/community";
import type { FC } from "react";
import { Card } from "@heroui/react";
import { Link } from "lucide-react";
import { useTranslation } from "react-i18next";
import { RevokeButton } from "@/components/buttons/revokeButton/revokeButton";
import { Section } from "@/components/layouts/section/section";
import { daysLeft } from "@/utils/dates/daysLeft";

interface OpenInvitesProps {
  invites: CommunityInvite[];
  isDisabled: boolean;
  onRevoke: (id: string) => Promise<unknown>;
}

/** Invites no server used yet: who each is for, when it expires, and a button to take it back. */
export const OpenInvites: FC<OpenInvitesProps> = ({ invites, isDisabled, onRevoke }) => {
  const { t } = useTranslation("communities");
  return (
    <Section label={t("invite.open")}>
      <Card className="list-card">
        <ul aria-label={t("invite.open")}>
          {invites.map((invite) => (
            <li key={invite.id} className="list-row py-2 ps-4 pe-2">
              <Link className="text-muted size-4 shrink-0" aria-hidden />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="row-title truncate">{t("invite.for", { label: invite.label })}</span>
                <span className="hint">{t("invite.expires", { count: daysLeft(invite.expiresAt) })}</span>
              </span>
              <RevokeButton label={t("invite.revoke")} title={t("invite.revokeTitle")} text={t("invite.revokeText")} isDisabled={isDisabled} onRevoke={async () => void (await onRevoke(invite.id))} />
            </li>
          ))}
        </ul>
      </Card>
    </Section>
  );
};
