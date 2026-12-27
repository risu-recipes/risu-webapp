import type { MealPlanEntry, MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { PlanSheet } from "./utils/planSheet";
import { useMemo, useState } from "react";
import { Content } from "@/components/layouts/content";
import { PlanLoading } from "@/components/loading/planLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { SectionError } from "@/components/states/sectionError/sectionError";
import { useEndReached } from "@/hooks/useEndReached";
import { localDay } from "@/utils/dates/localDay";
import { DayList } from "./dayList/dayList";
import { MonthView } from "./monthView/monthView";
import { PlanActions } from "./planActions/planActions";
import { PlanHeader } from "./planHeader/planHeader";
import { PlanSheets } from "./planSheets/planSheets";
import { useEntryActions } from "./useEntryActions";
import { useMealPlan } from "./useMealPlan";
import { usePlanMonth } from "./usePlanMonth";
import { usePlanView } from "./usePlanView";
import { usePlanWeeks } from "./usePlanWeeks";
import { indexEntries } from "./utils/planEntries";
import { fillRange, listRange, loadedDays, monthRange, shoppingRange } from "./utils/planRange";

/** `/meal-plan`: the stored plan as a list of the days from today on or as a month, with its rules and the way to the shopping list. */
export const MealPlan: FC = () => {
  const [planView, setPlanView] = usePlanView();
  // The device's date until the plan says which day it is in its own time zone
  const [today, setToday] = useState(localDay);
  const { weeks, showMore } = usePlanWeeks();
  const { shown, showMonthOf, selectedDate, pick } = usePlanMonth(today);
  const range = planView === "week" ? listRange(today, weeks) : monthRange(shown);
  const { view, error, isLoading, retry, reload } = useMealPlan(range);
  if (view && view.plan.today !== today) setToday(view.plan.today);
  const actions = useEntryActions(reload);
  const [sheet, setSheet] = useState<PlanSheet>(null);
  const endRef = useEndReached({ isActive: planView === "week" && !isLoading && error === undefined, onReached: showMore, step: weeks });

  const entries = useMemo(() => indexEntries(view?.entries ?? []), [view]);
  const plan = view?.plan;
  const onAdd = (date: string, slot: MealPlanSlot) => setSheet({ type: "add", place: { date, slotId: slot.id } });
  const onOpen = (entry: MealPlanEntry) => setSheet({ type: "menu", entry });
  /** Where days are still missing: the load that brings them, or its error */
  const missing = (days: number) => (error === undefined ? <PlanLoading days={days} /> : <SectionError onRetry={retry} />);

  if (error !== undefined && !view) return <ErrorState onRetry={retry} />;

  return (
    <Content narrow>
      <PlanHeader plan={plan} view={planView} onViewChange={setPlanView} />
      <PlanActions isDisabled={!plan} onFill={() => plan && setSheet({ type: "fill", range: fillRange(planView, today, plan.fillDays, shown) })} onAddToList={() => setSheet({ type: "list" })} />

      {!view || !plan ? (
        <PlanLoading />
      ) : planView === "week" ? (
        <>
          <DayList days={loadedDays(range, view)} slots={plan.slots} entries={entries} onAdd={onAdd} onOpen={onOpen} />
          {(isLoading || error !== undefined) && missing(3)}
          <div ref={endRef} />
        </>
      ) : (
        <MonthView
          shown={shown}
          today={today}
          timezone={plan.timezone}
          selectedDate={selectedDate}
          slots={plan.slots}
          entries={entries}
          loaded={view}
          fallback={error !== undefined || selectedDate < view.from || selectedDate > view.to ? missing(1) : undefined}
          onShow={showMonthOf}
          onSelect={pick}
          onAdd={onAdd}
          onOpen={onOpen}
        />
      )}

      {view && plan && <PlanSheets sheet={sheet} plan={plan} entries={entries} range={view} listRange={shoppingRange(planView, today, selectedDate)} actions={actions} onSheet={setSheet} />}
    </Content>
  );
};
