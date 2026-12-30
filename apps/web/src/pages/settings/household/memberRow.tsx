import type { HouseholdMember } from "@risu/shared/household";
import type { FC } from "react";
import { Button, Chip } from "@heroui/react";
import { Ellipsis } from "lucide-react";
import { useTranslation } from "react-i18next";
import { UserAvatar } from "@/components/badges/userAvatar/userAvatar";
import { formatDate } from "@/utils/dates/formatDate";
import { dietaryNeedsLine } from "@/utils/foods/contentText";

interface MemberRowProps {
  member: HouseholdMember;
  isSelf: boolean;
  /** Opens the sheet to hand over management or remove the member; only for a manager looking at someone else */
  onManage?: () => void;
}

export const MemberRow: FC<MemberRowProps> = ({ member, isSelf, onManage }) => {
  const { t } = useTranslation("household");
  const name = isSelf ? t("you", { name: member.displayName }) : member.displayName;
  const needs = dietaryNeedsLine(member.dietaryNeeds);
  return (
    <li className="list-row px-4 py-2">
      <UserAvatar image={member.avatarUrl} name={member.displayName} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="row-title truncate">{name}</span>
        {needs && <span className="hint">{needs}</span>}
        <span className="hint">{t("joined", { date: formatDate(member.joinedAt) })}</span>
      </span>
      {member.role === "manager" && (
        <Chip size="sm">
          {t("manager")}
        </Chip>
      )}
      {onManage && (
        <Button isIconOnly size="sm" variant="ghost" aria-label={t("member.manage", { name: member.displayName })} onPress={onManage}>
          <Ellipsis />
        </Button>
      )}
    </li>
  );
};
