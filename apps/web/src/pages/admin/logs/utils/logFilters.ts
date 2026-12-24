import type { LogArea, LogFilter, LogLevel } from "@risu/shared/log";
import { dayMs } from "@risu/shared/calendarDate";

export const LOG_TIME_RANGES = ["hour", "day", "week", "all"] as const;
export type LogTimeRange = (typeof LOG_TIME_RANGES)[number];

/** `all` leaves the filter out */
export type LogLevelChoice = "all" | LogLevel;
export type LogAreaChoice = "all" | LogArea;

export interface LogFilterState {
  search: string;
  /** The least severe level shown */
  minLevel: LogLevelChoice;
  area: LogAreaChoice;
  range: LogTimeRange;
}

export const DEFAULT_LOG_FILTERS: LogFilterState = { search: "", minLevel: "all", area: "all", range: "day" };

const rangeMs: Record<Exclude<LogTimeRange, "all">, number> = { hour: 60 * 60 * 1000, day: dayMs, week: 7 * dayMs };

/** The API filter for what the controls show; the time range ends now, so each reload moves it along */
export function logFilterQuery(state: LogFilterState, now: Date): LogFilter {
  const search = state.search.trim();
  return {
    ...(state.minLevel === "all" ? {} : { minLevel: state.minLevel }),
    ...(state.area === "all" ? {} : { area: state.area }),
    ...(state.range === "all" ? {} : { from: new Date(now.getTime() - rangeMs[state.range]).toISOString() }),
    ...(search ? { q: search } : {}),
  };
}
