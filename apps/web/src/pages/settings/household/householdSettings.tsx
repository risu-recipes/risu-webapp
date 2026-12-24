import type { Household } from "@risu/shared/household";
import type { FC } from "react";
import { Card, ListBox } from "@heroui/react";
import { Clock, Pencil } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";
import { toLanguage } from "../../../i18n/i18n";
import { timeZoneLabel } from "../../../utils/timeZones/timeZones";
import { RenameDialog } from "./renameDialog";
import { TimeZoneDialog } from "./timeZoneDialog";

interface HouseholdSettingsProps {
  household: Household;
  onChanged: () => void;
}

/** Name and time zone rows of the manager, each opening its dialog. */
export const HouseholdSettings: FC<HouseholdSettingsProps> = ({ household, onChanged }) => {
  const { t, i18n } = useTranslation("household");
  const [open, setOpen] = useState<"rename" | "timeZone" | null>(null);
  const [openings, setOpenings] = useState(0);
  const openDialog = (dialog: "rename" | "timeZone") => {
    setOpenings((count) => count + 1);
    setOpen(dialog);
  };
  return (
    <section className="flex flex-col gap-2">
      <Card className="list-card">
        <ListBox aria-label={t("title")}>
          <SettingsRow id="rename" icon={<Pencil />} title={t("rename.row")} description={household.name} onPress={() => openDialog("rename")} />
          <SettingsRow id="time-zone" icon={<Clock />} title={t("timeZone.row")} description={timeZoneLabel(household.timezone, toLanguage(i18n.language))} onPress={() => openDialog("timeZone")} />
        </ListBox>
      </Card>
      <p className="hint px-1">{t("timeZone.hint")}</p>
      {/* Keyed so each opening starts from the current value */}
      <RenameDialog key={`name-${openings}-${household.name}`} name={household.name} isOpen={open === "rename"} onOpenChange={(isOpen) => !isOpen && setOpen(null)} onChanged={onChanged} />
      <TimeZoneDialog key={`zone-${openings}-${household.timezone}`} timeZone={household.timezone} isOpen={open === "timeZone"} onOpenChange={(isOpen) => !isOpen && setOpen(null)} onChanged={onChanged} />
    </section>
  );
};
