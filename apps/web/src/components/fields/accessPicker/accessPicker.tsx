import type { AccessArea, AccessLevel, AreaAccess } from "@risu/shared/mcpAccess";
import type { FC } from "react";
import { Card } from "@heroui/react";
import { accessLevels } from "@risu/shared/mcpAccess";
import { useTranslation } from "react-i18next";
import { areaIcons } from "@/utils/integrations/accessText";
import { SegmentedControl } from "../segmentedControl/segmentedControl";

interface AccessPickerProps {
  /** The areas to list, in this order */
  areas: readonly AccessArea[];
  access: AreaAccess;
  onChange: (access: AreaAccess) => void;
  isDisabled?: boolean;
}

/** A card with a row per area: its name, and Off / Read / Edit beside it (below it where a large font leaves no room). */
export const AccessPicker: FC<AccessPickerProps> = ({ areas, access, onChange, isDisabled }) => {
  const { t } = useTranslation("integrations");
  const options = accessLevels.map((level) => ({ id: level, label: t(`access.level.${level}`) }));
  return (
    <Card className="list-card">
      <ul>
        {areas.map((area) => {
          const Icon = areaIcons[area];
          return (
            <li key={area} className="access-row">
              <Icon className={`size-4.5 shrink-0 ${area === "admin" ? "text-accent-ink" : "text-muted"}`} aria-hidden />
              <span className="access-row__name">{t(`access.area.${area}`)}</span>
              <div className="access-row__levels">
                <SegmentedControl<AccessLevel> label={t(`access.area.${area}`)} options={options} value={access[area]} isDisabled={isDisabled} onChange={(level) => onChange({ ...access, [area]: level })} />
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
};
