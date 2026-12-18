import type { Household } from "@risu/shared/household";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { LogOut } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../../components/confirmDialog/confirmDialog";
import { leaveOutcome } from "../../../utils/household/householdRules";
import { useHouseholdActions } from "./useHouseholdActions";

interface LeaveSectionProps {
  household: Household;
  onChanged: () => void;
}

/** The button to leave, with what leaving means for this person (a manager must hand over first, the last member deletes it). */
export const LeaveSection: FC<LeaveSectionProps> = ({ household, onChanged }) => {
  const { t } = useTranslation("household");
  const [isOpen, setIsOpen] = useState(false);
  const { isPending, leave } = useHouseholdActions(onChanged);
  const outcome = leaveOutcome(household);
  const text = { handOverFirst: t("leave.handOverText"), deletesHousehold: t("leave.lastText"), leaves: t("leave.text") }[outcome];

  return (
    <section className="flex flex-col gap-2">
      <Button variant="danger-soft" fullWidth onPress={() => setIsOpen(true)}>
        <LogOut />
        {t("leave.button")}
      </Button>
      <p className="hint px-1">{outcome === "handOverFirst" ? t("leave.handOverHint") : t("leave.hint")}</p>
      <ConfirmDialog
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={t("leave.title", { name: household.name })}
        confirmLabel={outcome === "handOverFirst" ? undefined : t("leave.confirm")}
        isPending={isPending}
        onConfirm={() => void leave()}
      >
        <p>{text}</p>
      </ConfirmDialog>
    </section>
  );
};
