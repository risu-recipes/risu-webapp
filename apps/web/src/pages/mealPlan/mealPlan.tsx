import type { MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { PlanSheet } from "./utils/planSheet";
import { Button, buttonVariants } from "@heroui/react";
import { ListTodo, RefreshCw, ShoppingCart } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ErrorState } from "../../components/errorState/errorState";
import { Content } from "../../components/layouts/content";
import { PlanLoading } from "../../components/loading/planLoading";
import { SegmentedControl } from "../../components/segmentedControl/segmentedControl";
import { MonthView } from "./monthView/monthView";
import { PlanHeader } from "./planHeader/planHeader";
import { PlanSheets } from "./planSheets/planSheets";
import { RangeNav } from "./rangeNav/rangeNav";
import { useEntryActions } from "./useEntryActions";
import { useMealPlan } from "./useMealPlan";
import { usePlanNavigation } from "./usePlanNavigation";
import { indexEntries } from "./utils/planEntries";
import { canShiftBack, deviceToday, isBeforeFloor, pickableDate, shoppingRange } from "./utils/planRange";
import { WeekView } from "./weekView/weekView";

/** `/meal-plan`: the stored plan as a week or a month, with its slots, rules and the range to the shopping list. */
export const MealPlan: FC = () => {
  const { t } = useTranslation("mealPlan");
  const [planToday, setPlanToday] = useState<string>();
  const nav = usePlanNavigation(useMemo(deviceToday, []), planToday);
  const { view, error, isLoading, retry, reload } = useMealPlan(nav.range);
  const actions = useEntryActions(reload);
  const [sheet, setSheet] = useState<PlanSheet>(null);

  const entries = useMemo(() => indexEntries(view?.entries ?? []), [view]);
  const plan = view?.plan;
  const today = plan?.today ?? deviceToday();
  // The plan's today decides which week opens, not the device's date (see usePlanNavigation); kept when it loads
  if (plan && plan.today !== planToday) setPlanToday(plan.today);
  const isShared = plan?.household != null;
  // While past days are hidden the plan starts at today: no way back from there, and a day before it cannot be picked
  const floor = plan && !plan.showPastDays ? plan.today : null;
  const selectedDate = pickableDate(nav.selectedDate, nav.anchor, floor);
  const { goToToday } = nav;
  const isBehind = isBeforeFloor(nav.view, nav.anchor, floor);
  // The setting was turned off (on another device) while a past week or month is open
  useEffect(() => {
    if (isBehind && floor) goToToday(floor);
  }, [isBehind, floor, goToToday]);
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
      {/* Three equal buttons as in the design; adding to the shopping list is the main action */}
      <div className="flex gap-2">
        <Link to="/meal-plan/rules" className={buttonVariants({ variant: "secondary", className: "min-w-0 flex-1 px-2" })}>
          <ListTodo />
          {t("rules.link")}
        </Link>
        <Button className="min-w-0 flex-1 px-2" variant="secondary" isDisabled={!plan} onPress={() => setSheet({ type: "fill" })}>
          <RefreshCw />
          {t("fill.button")}
        </Button>
        <Button className="min-w-0 flex-1 px-2" variant="primary" isDisabled={!plan} onPress={() => setSheet({ type: "list" })}>
          <ShoppingCart />
          {t("list.open")}
        </Button>
      </div>

      {isLoading || !plan ? (
        <PlanLoading />
      ) : nav.view === "week" ? (
        <WeekView anchor={nav.anchor} today={today} floor={floor} slots={plan.slots} entries={entries} isShared={isShared} onAdd={onAdd} onOpen={(entry) => setSheet({ type: "menu", entry })} />
      ) : (
        <MonthView anchor={nav.anchor} today={today} selectedDate={selectedDate} floor={floor} slots={plan.slots} entries={entries} isShared={isShared} onSelect={nav.selectDate} onAdd={onAdd} onOpen={(entry) => setSheet({ type: "menu", entry })} />
      )}

      {plan && <PlanSheets sheet={sheet} plan={plan} entries={entries} range={nav.range} listRange={shoppingRange(nav.view, nav.anchor, today, selectedDate)} actions={actions} onSheet={setSheet} />}
    </Content>
  );
};
