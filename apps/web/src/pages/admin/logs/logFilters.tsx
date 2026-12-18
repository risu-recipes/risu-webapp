import type { FC } from "react";
import type { LogAreaChoice, LogFilterState, LogLevelChoice, LogTimeRange } from "../../../utils/admin/logFilters";
import { Description, Label, ListBox, SearchField, Select, Switch } from "@heroui/react";
import { logAreas, logLevels } from "@risu/shared/log";
import { useTranslation } from "react-i18next";
import { LOG_TIME_RANGES } from "../../../utils/admin/logFilters";

const LEVELS: LogLevelChoice[] = ["all", ...logLevels];
const AREAS: LogAreaChoice[] = ["all", ...logAreas];

interface FilterSelectProps<Id extends string> {
  label: string;
  value: Id;
  options: { id: Id; label: string }[];
  onChange: (id: Id) => void;
}

function FilterSelect<Id extends string>({ label, value, options, onChange }: FilterSelectProps<Id>) {
  return (
    <Select fullWidth value={value} onChange={(key) => key && onChange(String(key) as Id)}>
      <Label>{label}</Label>
      <Select.Trigger>
        <Select.Value />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover>
        <ListBox>
          {options.map((option) => (
            <ListBox.Item key={option.id} id={option.id} textValue={option.label}>
              {option.label}
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  );
}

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
      <SearchField fullWidth aria-label={t("logs.search")} value={filters.search} onChange={(search) => onChange({ search })}>
        <SearchField.Group>
          <SearchField.SearchIcon />
          <SearchField.Input placeholder={t("logs.search")} />
          <SearchField.ClearButton />
        </SearchField.Group>
      </SearchField>
      <div className="grid grid-cols-2 gap-3">
        <FilterSelect<LogLevelChoice>
          label={t("logs.level")}
          value={filters.minLevel}
          options={LEVELS.map((id) => ({ id, label: t(`logs.levels.${id}`) }))}
          onChange={(minLevel) => onChange({ minLevel })}
        />
        <FilterSelect<LogAreaChoice> label={t("logs.area")} value={filters.area} options={AREAS.map((id) => ({ id, label: t(`logs.areas.${id}`) }))} onChange={(area) => onChange({ area })} />
        <FilterSelect<LogTimeRange>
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
