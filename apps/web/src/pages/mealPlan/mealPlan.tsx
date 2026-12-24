import type { MealPlanInfo, MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { PlanSheet } from "./utils/planSheet";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { SegmentedControl } from "@/components/fields/segmentedControl/segmentedControl";
import { Content } from "@/components/layouts/content";
import { PlanLoading } from "@/components/loading/planLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { localDay } from "@/utils/dates/localDay";
import { MonthView } from "./monthView/monthView";
import { PlanActions } from "./planActions/planActions";
import { PlanHeader } from "./planHeader/planHeader";
import { PlanSheets } from "./planSheets/planSheets";
import { RangeNav } from "./rangeNav/rangeNav";
import { useEntryActions } from "./useEntryActions";
import { useMealPlan } from "./useMealPlan";
import { usePlanNavigation } from "./usePlanNavigation";
import { indexEntries } from "./utils/planEntries";
import { canShiftBack, futureRange, isBeforeFloor, pickableDate, shoppingRange } from "./utils/planRange";
import { WeekView } from "./weekView/weekView";

/** `/meal-plan`: the stored plan as a week or a month, with its slots, rules and the range to the shopping list. */
export const MealPlan: FC = () => {
  const { t } = useTranslation("mealPlan");
  // Kept while another week loads, so the title and the row above the days stay as they are
  const [plan, setPlan] = useState<MealPlanInfo>();
  // The plan's today decides which week opens, not the device's date (see usePlanNavigation)
  const nav = usePlanNavigation(useMemo(() => localDay(), []), plan?.today);
  const { view, error, isLoading, retry, reload } = useMealPlan(nav.range);
  if (view && view.plan !== plan) setPlan(view.plan);
  const actions = useEntryActions(reload);
  const [sheet, setSheet] = useState<PlanSheet>(null);

  const entries = useMemo(() => indexEntries(view?.entries ?? []), [view]);
  const today = plan?.today ?? localDay();
  // While past days are hidden the plan starts at today: no way back from there, and a day before it cannot be picked
  const floor = plan && !plan.showPastDays ? plan.today : null;
  const selectedDate = pickableDate(nav.selectedDate, nav.anchor, floor);
  const { goToToday } = nav;
  const isBehind = isBeforeFloor(nav.view, nav.anchor, floor);
  // The setting was turned off (on another device) while a past week or month is open
  useEffect(() => {
    if (isBehind && floor) goToToday(floor);
  }, [isBehind, floor, goToToday]);
  const onFill = () => setSheet({ type: "fill", range: futureRange(nav.range, today) });
  const onAdd = (date: string, slot: MealPlanSlot) => setSheet({ type: "add", place: { date, slotId: slot.id } });

  if (error !== undefined && !view) return <ErrorState onRetry={retry} />;

  return (
    <Content pageFooter narrow>
      <PlanHeader plan={plan} />
      <RangeNav view={nav.view} anchor={nav.anchor} today={today} canGoBack={canShiftBack(nav.view, nav.anchor, floor)} onPrevious={nav.previous} onNext={nav.next} onToday={() => nav.goToToday(today)} />
      <SegmentedControl
        label={t("view.label")}
        value={nav.view}
        onChange={nav.setView}
        options={[
          { id: "week", label: t("view.week") },
          { id: "month", label: t("view.month") },
        ]}
      />
      <PlanActions isDisabled={!plan} onFill={onFill} onAddToList={() => setSheet({ type: "list" })} />

      {isLoading || !plan ? (
        <PlanLoading />
      ) : nav.view === "week" ? (
        <WeekView anchor={nav.anchor} today={today} floor={floor} slots={plan.slots} entries={entries} onAdd={onAdd} onOpen={(entry) => setSheet({ type: "menu", entry })} />
      ) : (
        <MonthView anchor={nav.anchor} today={today} selectedDate={selectedDate} floor={floor} slots={plan.slots} entries={entries} onSelect={nav.selectDate} onAdd={onAdd} onOpen={(entry) => setSheet({ type: "menu", entry })} />
      )}

      {plan && <PlanSheets sheet={sheet} plan={plan} entries={entries} range={nav.range} listRange={shoppingRange(nav.view, nav.anchor, today, selectedDate)} actions={actions} onSheet={setSheet} />}
    </Content>
  );
};
