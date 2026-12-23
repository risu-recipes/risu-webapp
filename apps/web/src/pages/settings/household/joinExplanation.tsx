import type { ReceivedHouseholdInvite } from "@risu/shared/household";
import type { FC } from "react";
import { Card } from "@heroui/react";
import { Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Notice } from "../../../components/notice/notice";

interface JoinExplanationProps {
  /** Without a member count (an invite seen in the notifications) the row about the members is left out */
  invite: Partial<Pick<ReceivedHouseholdInvite, "memberCount">>;
}

/**
 * What joining a household means, so nobody confirms without knowing what is shared, and a note (it sits just above the
 * confirm button) that their own meal plan and shopping list are hidden until they leave.
 */
export const JoinExplanation: FC<JoinExplanationProps> = ({ invite }) => {
  const { t } = useTranslation("household");
  const rows = [
    ...(invite.memberCount === undefined ? [] : [{ icon: <Users />, text: t("join.members", { count: invite.memberCount }) }]),
    { icon: <Users />, text: t("join.sharedRecipes") },
  ];
  return (
    <div className="flex flex-col gap-3">
      <Card className="list-card">
        <ul>
          {rows.map(({ icon, text }) => (
            <li key={text} className="info-row">
              {icon}
              <span className="text-sm">{text}</span>
            </li>
          ))}
        </ul>
      </Card>
      <Notice>{t("planNote")}</Notice>
    </div>
  );
};
