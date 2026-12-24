import type { MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { Card } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DeleteDialog } from "../../../components/deleteDialog/deleteDialog";
import { ErrorState } from "../../../components/errorState/errorState";
import { RowsLoading } from "../../../components/loading/rowsLoading";
import { SubPage } from "../../../components/subPage/subPage";
import { usePlanInfo } from "../usePlanInfo";
import { slotLabel } from "../utils/planEntries";
import { addSlot, canRemoveSlot, moveSlotTo, removeSlot, renameSlot } from "../utils/slotList";
import { CalendarFeed } from "./calendarFeed";
import { FillDaysRow } from "./fillDaysRow";
import { PlanSwitch } from "./planSwitch";
import { SlotList } from "./slotList";
import { SlotNameSheet } from "./slotNameSheet";
import { TimeZoneRow } from "./timeZoneRow";
import { usePlanSettings } from "./usePlanSettings";

/** The sheet's subject: a slot to rename, or `null` for a new one; unset while it is closed */
type NameSheet = MealPlanSlot | null | undefined;

/** `/meal-plan/settings`: the meal slots, the planning card (how far ahead, using up ingredients, past days, time zone) and the calendar feed. */
export const PlanSettings: FC = () => {
  const { t } = useTranslation("mealPlan");
  const { plan, error, retry, reload } = usePlanInfo();
  const settings = usePlanSettings(reload, plan?.version);
  const [naming, setNaming] = useState<NameSheet>();
  const [removing, setRemoving] = useState<MealPlanSlot>();
  const [isRemoveOpen, setIsRemoveOpen] = useState(false);

  if (error !== undefined && !plan) return <ErrorState onRetry={retry} />;

  const saveName = (name: string) => {
    if (!plan) return Promise.resolve(false);
    if (naming) return name === slotLabel(naming) ? Promise.resolve(true) : settings.changeSlots(renameSlot(plan.slots, naming.id, name));
    return settings.changeSlots(addSlot(plan.slots, name));
  };

  const startRemoving = (slot: MealPlanSlot) => {
    setNaming(undefined);
    setRemoving(slot);
    setIsRemoveOpen(true);
  };

  return (
    <SubPage title={t("settings.title")} backTo="/meal-plan">
      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("settings.slots.title")}</p>
        {plan ? (
          <SlotList
            slots={plan.slots}
            onEdit={setNaming}
            onReorder={(slot, toIndex) => settings.changeSlots(moveSlotTo(plan.slots, slot.id, toIndex))}
            onAdd={() => setNaming(null)}
          />
        ) : (
          <RowsLoading count={4} padding="tight" lead="handle" lines={0} />
        )}
      </section>
      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("settings.planning")}</p>
        {plan ? (
          <Card className="list-card">
            <FillDaysRow fillDays={plan.fillDays} isDisabled={settings.isPending} onChange={(days) => void settings.changeFillDays(days)} />
            <PlanSwitch label={t("settings.useUp.label")} hint={t("settings.useUp.hint")} isSelected={plan.useUpIngredients} isDisabled={settings.isPending} onChange={(useUp) => void settings.changeUseUp(useUp)} />
            <PlanSwitch label={t("settings.showPastDays")} isSelected={plan.showPastDays} isDisabled={settings.isPending} onChange={(show) => void settings.changeShowPastDays(show)} />
            <TimeZoneRow timeZone={plan.timezone} isHousehold={plan.household !== null} onChanged={reload} />
          </Card>
        ) : (
          <RowsLoading count={4} trailing="button" padding="dense" />
        )}
      </section>
      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("settings.feed.title")}</p>
        <CalendarFeed />
      </section>

      {naming !== undefined && (
        <SlotNameSheet
          key={naming?.id ?? "new"}
          name={naming ? slotLabel(naming) : undefined}
          isPending={settings.isPending}
          onRemove={naming ? () => startRemoving(naming) : undefined}
          canRemove={plan && canRemoveSlot(plan.slots)}
          onSave={saveName}
          onClose={() => setNaming(undefined)}
        />
      )}
      <DeleteDialog
        isOpen={isRemoveOpen}
        onClose={() => setIsRemoveOpen(false)}
        onDelete={async () => void (plan && removing && (await settings.changeSlots(removeSlot(plan.slots, removing.id), t("settings.slots.removed"))))}
        title={t("settings.slots.removeTitle", { name: removing ? slotLabel(removing) : "" })}
        description={t("settings.slots.removeDescription")}
      />
    </SubPage>
  );
};
