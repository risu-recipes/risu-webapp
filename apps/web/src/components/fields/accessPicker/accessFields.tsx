import type { FC, ReactNode } from "react";
import type { AccessChoice } from "./useAccessChoice";
import { accessAreas } from "@risu/shared/mcpAccess";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/contexts/authContext";
import { SegmentedControl } from "../segmentedControl/segmentedControl";
import { AccessEndsSelect } from "./accessEndsSelect";
import { AccessLevelsInfo } from "./accessLevelsInfo";
import { AccessPicker } from "./accessPicker";
import { accessPresets } from "./accessPreset";

interface AccessFieldsProps {
  choice: AccessChoice;
  /** Heading over the areas */
  label?: ReactNode;
  isDisabled?: boolean;
}

/**
 * A preset for all areas at once, the areas with Off / Read / Edit, the admin area in its own card for admins, what the
 * levels allow, and when access ends.
 * The same fields on the consent page, for a connected AI in the settings, and for API keys.
 */
export const AccessFields: FC<AccessFieldsProps> = ({ choice, label, isDisabled }) => {
  const { t } = useTranslation("integrations");
  const { isAdmin } = useAuth();
  const ends = choice.ends;
  return (
    <>
      <section className="flex flex-col gap-3">
        {label && <h2 className="section-label px-1">{label}</h2>}
        <SegmentedControl label={t("access.preset.label")} options={accessPresets.map((id) => ({ id, label: t(`access.preset.${id}`) }))} value={choice.preset} isDisabled={isDisabled} onChange={choice.choosePreset} />
        <AccessPicker areas={accessAreas} access={choice.access} onChange={choice.setAccess} isDisabled={isDisabled} />
        {isAdmin && <AccessPicker areas={["admin"]} access={choice.access} onChange={choice.setAccess} isDisabled={isDisabled} />}
        <AccessLevelsInfo areas={isAdmin ? [...accessAreas, "admin"] : accessAreas} />
      </section>
      <AccessEndsSelect
        value={ends}
        onChange={choice.setEnds}
        currentEnd={choice.currentEnd}
        error={choice.adminNeedsEnd ? t("access.adminNeedsEnd") : undefined}
        isDisabled={isDisabled}
      />
      {choice.isEmpty && <p className="hint px-1">{t("access.nothingAllowed")}</p>}
    </>
  );
};
