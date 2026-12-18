import type { Household } from "@risu/shared/household";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AuthNotice } from "../../../components/authNotice/authNotice";
import { isManager } from "../../../utils/household/householdRules";
import { HouseholdMembers } from "./householdMembers";
import { HouseholdSettings } from "./householdSettings";
import { InviteSheet } from "./inviteSheet";
import { LeaveSection } from "./leaveSection";

interface HouseholdViewProps {
  household: Household;
  viewerId: string;
  onChanged: () => void;
}

/** The viewer's household: members, and for the manager inviting, renaming and the time zone; everyone can leave. */
export const HouseholdView: FC<HouseholdViewProps> = ({ household, viewerId, onChanged }) => {
  const { t } = useTranslation("household");
  const [isInviting, setIsInviting] = useState(false);
  const manager = isManager(household);

  return (
    <>
      <div>
        <h2 className="section-title text-2xl">{household.name}</h2>
        <p className="hint">{t("memberCount", { count: household.members.length })}</p>
      </div>

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("members")}</p>
        <HouseholdMembers household={household} viewerId={viewerId} onChanged={onChanged} />
        {manager ? (
          <Button variant="secondary" fullWidth onPress={() => setIsInviting(true)}>
            <Plus />
            {t("invite.button")}
          </Button>
        ) : (
          <p className="hint px-1">{t("managerOnly")}</p>
        )}
      </section>

      {manager && <HouseholdSettings household={household} onChanged={onChanged} />}

      <AuthNotice>{t("shares")}</AuthNotice>

      <LeaveSection household={household} onChanged={onChanged} />

      {manager && <InviteSheet householdName={household.name} isOpen={isInviting} onOpenChange={setIsInviting} />}
    </>
  );
};
