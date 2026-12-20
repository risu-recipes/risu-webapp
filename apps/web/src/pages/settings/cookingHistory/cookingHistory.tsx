import type { CookingScope } from "@risu/shared/recipe";
import type { FC } from "react";
import type { HistoryView } from "./cookingDays";
import { Card } from "@heroui/react";
import { cookingScopes } from "@risu/shared/recipe";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { ChipGroup } from "../../../components/chipGroup/chipGroup";
import { PhotoRowsLoading } from "../../../components/loading/photoRowsLoading";
import { SectionError } from "../../../components/sectionError/sectionError";
import { SegmentedControl } from "../../../components/segmentedControl/segmentedControl";
import { SubPage } from "../../../components/subPage/subPage";
import { localDay } from "../../../utils/recipeUtils/cookedHidden";
import { monthLabel } from "../../mealPlan/utils/planDates";
import { useHousehold } from "../household/useHousehold";
import { historyViews, monthAnchor, monthFromParam, shiftMonthKey } from "./cookingDays";
import { DayList } from "./dayList";
import { HistoryCalendar } from "./historyCalendar";
import { MonthNav } from "./monthNav";
import { useCookingHistory } from "./useCookingHistory";

const isView = (value: string | null): value is HistoryView => historyViews.includes(value as HistoryView);
const isScope = (value: string | null): value is CookingScope => cookingScopes.includes(value as CookingScope);

/** `/settings/cooking-history`: what was cooked in a month, as a list by day or a calendar, for the viewer or their household. */
export const CookingHistory: FC = () => {
  const { t } = useTranslation("settings");
  const [params, setParams] = useSearchParams();
  const today = useMemo(() => localDay(), []);
  const { household } = useHousehold();
  const month = monthFromParam(params.get("month"), today);
  const rawView = params.get("view");
  const rawScope = params.get("scope");
  const view: HistoryView = isView(rawView) ? rawView : "list";
  // Without a household "household" would only repeat "just me", so the chips are not offered and the address cannot ask for it
  const scope: CookingScope = household && isScope(rawScope) ? rawScope : "me";
  const [picked, setPicked] = useState<string | null>(null);
  const { history, groups, error, isLoading, retry } = useCookingHistory(month, scope);

  // Only what differs from the defaults goes into the address
  const update = (changes: { view?: HistoryView; scope?: CookingScope; month?: string }) => {
    const next = { view, scope, month, ...changes };
    const search = new URLSearchParams();
    if (next.view !== "list") search.set("view", next.view);
    if (next.scope !== "me") search.set("scope", next.scope);
    if (next.month !== today.slice(0, 7)) search.set("month", next.month);
    setParams(search);
  };
  const goTo = (target: string) => {
    setPicked(null);
    update({ month: target });
  };

  const summary = history ? `${t("cookingHistory.meals", { count: history.totals.meals })} \u00B7 ${t("cookingHistory.recipes", { count: history.totals.recipes })}` : null;

  return (
    <SubPage title={t("cookingHistory.title")} backTo="/settings">
      <MonthNav month={month} today={today} canGoNext={month < today.slice(0, 7)} onPrevious={() => goTo(shiftMonthKey(month, -1))} onNext={() => goTo(shiftMonthKey(month, 1))} onThisMonth={() => goTo(today.slice(0, 7))} />
      <SegmentedControl
        label={t("cookingHistory.view.label")}
        value={view}
        onChange={(next) => update({ view: next })}
        options={[
          { id: "list", label: t("cookingHistory.view.list") },
          { id: "calendar", label: t("cookingHistory.view.calendar") },
        ]}
      />
      {household && (
        <ChipGroup
          label={t("cookingHistory.scope.label")}
          isLabelHidden
          selectionMode="single"
          value={scope}
          onChange={(next) => update({ scope: next as CookingScope })}
          options={[
            { id: "me", label: t("cookingHistory.scope.me") },
            { id: "household", label: t("cookingHistory.scope.household") },
          ]}
        />
      )}
      {error !== undefined ? (
        <SectionError message={t("cookingHistory.loadFailed")} onRetry={retry} />
      ) : isLoading || !history ? (
        <PhotoRowsLoading bordered count={6} />
      ) : (
        <>
          <p className="hint px-1" aria-live="polite">
            {history.totals.meals === 0 ? t("cookingHistory.summaryEmpty", { month: monthLabel(monthAnchor(month), today) }) : summary}
          </p>
          {view === "calendar" ? (
            <HistoryCalendar month={month} today={today} groups={groups} scope={scope} picked={picked} onPick={setPicked} />
          ) : groups.length === 0 ? (
            <Card className="gap-1">
              <p className="row-title">{t("cookingHistory.emptyTitle")}</p>
              <p className="hint">{t("cookingHistory.emptyText")}</p>
            </Card>
          ) : (
            <DayList groups={groups} today={today} scope={scope} />
          )}
        </>
      )}
    </SubPage>
  );
};
