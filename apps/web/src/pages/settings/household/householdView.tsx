import type { Household } from "@risu/shared/household";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Section } from "@/components/layouts/section/section";
import { Notice } from "@/components/states/notice/notice";
import { HouseholdMembers } from "./householdMembers";
import { HouseholdSettings } from "./householdSettings";
import { InviteSheet } from "./inviteSheet";
import { LeaveSection } from "./leaveSection";
import { isManager } from "./utils/householdRules";

interface HouseholdViewProps {
  household: Household;
  viewerId: string;
  onChanged: () => void;
}

/** The viewer's household: members, and for the manager inviting and renaming; everyone can leave. */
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

      <Section label={t("members")}>
        <HouseholdMembers household={household} viewerId={viewerId} onChanged={onChanged} />
        {manager ? (
          <Button variant="secondary" fullWidth onPress={() => setIsInviting(true)}>
            <Plus />
            {t("invite.button")}
          </Button>
        ) : (
          <p className="hint px-1">{t("managerOnly")}</p>
        )}
      </Section>

      {manager && <HouseholdSettings household={household} onChanged={onChanged} />}

      <Notice>{t("shares")}</Notice>

      <LeaveSection household={household} onChanged={onChanged} />

      {manager && <InviteSheet householdName={household.name} isOpen={isInviting} onOpenChange={setIsInviting} />}
    </>
  );
};
