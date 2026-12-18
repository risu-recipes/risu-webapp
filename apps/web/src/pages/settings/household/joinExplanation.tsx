import type { ReceivedHouseholdInvite } from "@risu/shared/household";
import type { FC } from "react";
import { Card } from "@heroui/react";
import { CalendarDays, Users } from "lucide-react";
import { useTranslation } from "react-i18next";

interface JoinExplanationProps {
  /** Without a member count (an invite seen in the notifications) the row about the members is left out */
  invite: Partial<Pick<ReceivedHouseholdInvite, "memberCount">>;
}

/** What joining a household means, so nobody confirms without knowing what is shared. */
export const JoinExplanation: FC<JoinExplanationProps> = ({ invite }) => {
  const { t } = useTranslation("household");
  const rows = [
    ...(invite.memberCount === undefined ? [] : [{ icon: <Users />, text: t("join.members", { count: invite.memberCount }) }]),
    { icon: <Users />, text: t("join.sharedRecipes") },
    { icon: <CalendarDays />, text: t("join.sharedPlan") },
  ];
  return (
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
  );
};
