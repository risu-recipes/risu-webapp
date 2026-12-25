import type { FC } from "react";
import type { LogAreaChoice, LogFilterState, LogLevelChoice, LogTimeRange } from "./utils/logFilters";
import { Description, Label, Switch } from "@heroui/react";
import { logAreas, logLevels, maxLogSearchLength } from "@risu/shared/log";
import { useTranslation } from "react-i18next";
import { OptionSelect } from "@/components/fields/optionSelect/optionSelect";
import { SearchBox } from "@/components/fields/searchBox/searchBox";
import { LOG_TIME_RANGES } from "./utils/logFilters";

const LEVELS: LogLevelChoice[] = ["all", ...logLevels];
const AREAS: LogAreaChoice[] = ["all", ...logAreas];

interface LogFiltersProps {
  filters: LogFilterState;
  onChange: (patch: Partial<LogFilterState>) => void;
  autoRefresh: boolean;
  onAutoRefreshChange: (on: boolean) => void;
}

/** Search, minimum level, area and time range of the log list, and the auto-refresh switch. */
export const LogFilters: FC<LogFiltersProps> = ({ filters, onChange, autoRefresh, onAutoRefreshChange }) => {
  const { t } = useTranslation("admin");
  return (
    <div className="flex flex-col gap-3">
      <SearchBox label={t("logs.search")} value={filters.search} onChange={(search) => onChange({ search })} maxLength={maxLogSearchLength} />
      <div className="grid grid-cols-2 gap-3">
        <OptionSelect<LogLevelChoice>
          label={t("logs.level")}
          value={filters.minLevel}
          options={LEVELS.map((id) => ({ id, label: t(`logs.levels.${id}`) }))}
          onChange={(minLevel) => onChange({ minLevel })}
        />
        <OptionSelect<LogAreaChoice> label={t("logs.area")} value={filters.area} options={AREAS.map((id) => ({ id, label: t(`logs.areas.${id}`) }))} onChange={(area) => onChange({ area })} />
        <OptionSelect<LogTimeRange>
          label={t("logs.time")}
          value={filters.range}
          options={LOG_TIME_RANGES.map((id) => ({ id, label: t(`logs.ranges.${id}`) }))}
          onChange={(range) => onChange({ range })}
        />
        <Switch className="self-end" isSelected={autoRefresh} onChange={onAutoRefreshChange}>
          <Switch.Content>
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
            <Label>{t("logs.autoRefresh")}</Label>
          </Switch.Content>
          <Description>{t("logs.autoRefreshHint")}</Description>
        </Switch>
      </div>
    </div>
  );
};
