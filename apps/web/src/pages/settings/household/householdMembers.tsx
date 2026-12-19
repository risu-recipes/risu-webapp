import type { Household, HouseholdMember } from "@risu/shared/household";
import type { FC } from "react";
import { Card, ListBox } from "@heroui/react";
import { Crown, UserMinus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../../components/confirmDialog/confirmDialog";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";
import { canManageMember, sortMembers } from "../../../utils/household/householdRules";
import { MemberRow } from "./memberRow";
import { useHouseholdActions } from "./useHouseholdActions";

type Step = "menu" | "handOver" | "remove";

interface HouseholdMembersProps {
  household: Household;
  viewerId: string;
  onChanged: () => void;
}

/** The members list; a manager opens a sheet per member to hand over management or remove them (each asks to confirm). */
export const HouseholdMembers: FC<HouseholdMembersProps> = ({ household, viewerId, onChanged }) => {
  const { t } = useTranslation(["household", "common"]);
  const [selected, setSelected] = useState<{ member: HouseholdMember; step: Step } | null>(null);
  const actions = useHouseholdActions(onChanged);
  const close = () => setSelected(null);
  const member = selected?.member;
  const name = member?.displayName ?? "";

  const confirm = async (action: () => Promise<boolean>) => {
    if (await action()) close();
  };

  return (
    <>
      <Card className="list-card">
        <ul>
          {sortMembers(household.members, viewerId).map((entry) => (
            <MemberRow
              key={entry.userId}
              member={entry}
              isSelf={entry.userId === viewerId}
              onManage={canManageMember(household, entry, viewerId) ? () => setSelected({ member: entry, step: "menu" }) : undefined}
            />
          ))}
        </ul>
      </Card>

      <ResponsiveDialog isOpen={selected?.step === "menu"} onOpenChange={(open) => !open && close()} title={name}>
        <ResponsiveDialog.Body>
          <Card className="list-card">
            <ListBox aria-label={t("member.manage", { name })}>
              <SettingsRow id="hand-over" icon={<Crown />} title={t("member.makeManager")} onPress={() => member && setSelected({ member, step: "handOver" })} />
              <SettingsRow id="remove" variant="danger" icon={<UserMinus />} title={t("member.remove")} onPress={() => member && setSelected({ member, step: "remove" })} />
            </ListBox>
          </Card>
        </ResponsiveDialog.Body>
      </ResponsiveDialog>

      <ConfirmDialog
        isOpen={selected?.step === "handOver"}
        onClose={close}
        status="accent"
        title={t("member.handOverTitle", { name })}
        confirmLabel={t("member.handOverConfirm")}
        isPending={actions.isPending}
        onConfirm={() => member && confirm(() => actions.handOver(member.userId, name))}
      >
        <p>{t("member.handOverText", { name })}</p>
      </ConfirmDialog>

      <ConfirmDialog
        isOpen={selected?.step === "remove"}
        onClose={close}
        title={t("member.removeTitle", { name })}
        confirmLabel={t("member.removeConfirm")}
        isPending={actions.isPending}
        onConfirm={() => member && confirm(() => actions.removeMember(member.userId, name))}
      >
        <p>{t("member.removeText", { name })}</p>
      </ConfirmDialog>
    </>
  );
};
