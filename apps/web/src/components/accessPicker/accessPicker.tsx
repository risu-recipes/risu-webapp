import type { AccessArea, AccessLevel, AreaAccess } from "@risu/shared/mcpAccess";
import type { FC } from "react";
import { Card } from "@heroui/react";
import { accessLevels } from "@risu/shared/mcpAccess";
import { useTranslation } from "react-i18next";
import { areaIcons } from "../../utils/integrations/accessText";
import { SegmentedControl } from "../segmentedControl/segmentedControl";

interface AccessPickerProps {
  /** The areas to list, in this order */
  areas: readonly AccessArea[];
  access: AreaAccess;
  onChange: (access: AreaAccess) => void;
  isDisabled?: boolean;
}

/** A card with a row per area: its name, Off / Read / Read and write, and a sentence on what the choice allows. */
export const AccessPicker: FC<AccessPickerProps> = ({ areas, access, onChange, isDisabled }) => {
  const { t } = useTranslation("integrations");
  const options = accessLevels.map((level) => ({ id: level, label: t(`access.level.${level}`) }));
  return (
    <Card className="list-card">
      <ul>
        {areas.map((area) => {
          const Icon = areaIcons[area];
          const level = access[area];
          return (
            <li key={area} className="border-separator flex flex-col gap-2.5 border-b px-4 py-3.5 last:border-b-0">
              <span className="flex items-center gap-3">
                <Icon className={`size-5 shrink-0 ${area === "admin" ? "text-accent-ink" : "text-muted"}`} aria-hidden />
                <span className="row-title">{t(`access.area.${area}`)}</span>
              </span>
              <SegmentedControl<AccessLevel> label={t(`access.area.${area}`)} options={options} value={level} isDisabled={isDisabled} onChange={(next) => onChange({ ...access, [area]: next })} />
              <p className="hint">{accessSentence(t, area, level)}</p>
            </li>
          );
        })}
      </ul>
    </Card>
  );
};

type T = ReturnType<typeof useTranslation<"integrations">>["t"];

/** What the choice for an area allows, in one plain sentence */
function accessSentence(t: T, area: AccessArea, level: AccessLevel): string {
  if (level === "off") return area === "admin" ? t("access.text.admin.off") : t("access.text.off");
  return t(`access.text.${area}.${level}`);
}
