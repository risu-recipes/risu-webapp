import type { Household } from "@risu/shared/household";
import type { FC } from "react";
import { Card, ListBox } from "@heroui/react";
import { Pencil } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";
import { RenameDialog } from "./renameDialog";

interface HouseholdSettingsProps {
  household: Household;
  onChanged: () => void;
}

/** The household's name, which its manager changes in a dialog. */
export const HouseholdSettings: FC<HouseholdSettingsProps> = ({ household, onChanged }) => {
  const { t } = useTranslation("household");
  const [isRenaming, setIsRenaming] = useState(false);
  const [openings, setOpenings] = useState(0);
  const startRenaming = () => {
    setOpenings((count) => count + 1);
    setIsRenaming(true);
  };
  return (
    <>
      <Card className="list-card">
        <ListBox aria-label={t("title")}>
          <SettingsRow id="rename" icon={<Pencil />} title={t("rename.row")} description={household.name} onPress={startRenaming} />
        </ListBox>
      </Card>
      {/* Keyed so each opening starts from the current value */}
      <RenameDialog key={`${openings}-${household.name}`} name={household.name} isOpen={isRenaming} onOpenChange={setIsRenaming} onChanged={onChanged} />
    </>
  );
};
