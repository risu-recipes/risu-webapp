import type { MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DeleteDialog } from "../../../components/deleteDialog/deleteDialog";
import { ErrorState } from "../../../components/errorState/errorState";
import { RowsLoading } from "../../../components/loading/rowsLoading";
import { SettingCardLoading } from "../../../components/loading/settingCardLoading";
import { SubPage } from "../../../components/subPage/subPage";
import { usePlanInfo } from "../usePlanInfo";
import { slotLabel } from "../utils/planEntries";
import { addSlot, moveSlotTo, removeSlot, renameSlot } from "../utils/slotList";
import { CalendarFeedCard } from "./calendarFeedCard";
import { FillDaysCard } from "./fillDaysCard";
import { ShowPastDaysCard } from "./showPastDaysCard";
import { SlotList } from "./slotList";
import { SlotNameSheet } from "./slotNameSheet";
import { TimeZoneCard } from "./timeZoneCard";
import { usePlanSettings } from "./usePlanSettings";
import { UseUpSwitch } from "./useUpSwitch";

/** The sheet's subject: a slot to rename, or `null` for a new one; unset while it is closed */
type NameSheet = MealPlanSlot | null | undefined;

/** `/meal-plan/settings`: the meal slots, how far ahead the rules fill, whether past days show, and the calendar feed. */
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

  return (
    <SubPage title={t("settings.title")} backTo="/meal-plan">
      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("settings.slots.title")}</p>
        {plan ? (
          <SlotList
            slots={plan.slots}
            onRename={setNaming}
            onRemove={(slot) => {
              setRemoving(slot);
              setIsRemoveOpen(true);
            }}
            onReorder={(slot, toIndex) => settings.changeSlots(moveSlotTo(plan.slots, slot.id, toIndex))}
            onAdd={() => setNaming(null)}
          />
        ) : (
          <RowsLoading count={3} padding="tight" lead="handle" lines={0} trailing="icon-buttons" hasButton />
        )}
      </section>
      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("settings.fill.title")}</p>
        {plan ? (
          <FillDaysCard fillDays={plan.fillDays} isDisabled={settings.isPending} onChange={(days) => void settings.changeFillDays(days)}>
            <UseUpSwitch useUpIngredients={plan.useUpIngredients} isDisabled={settings.isPending} onChange={(useUp) => void settings.changeUseUp(useUp)} />
          </FillDaysCard>
        ) : (
          <SettingCardLoading variant="stepper" />
        )}
      </section>
      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("settings.past.title")}</p>
        {plan ? <ShowPastDaysCard showPastDays={plan.showPastDays} isDisabled={settings.isPending} onChange={(show) => void settings.changeShowPastDays(show)} /> : <SettingCardLoading variant="switch" />}
      </section>
      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("settings.timezone.title")}</p>
        {plan ? <TimeZoneCard timeZone={plan.timezone} isHousehold={plan.household !== null} onChanged={reload} /> : <SettingCardLoading variant="text" />}
      </section>
      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("settings.feed.section")}</p>
        <CalendarFeedCard />
      </section>

      {naming !== undefined && <SlotNameSheet key={naming?.id ?? "new"} name={naming ? slotLabel(naming) : undefined} isPending={settings.isPending} onSave={saveName} onClose={() => setNaming(undefined)} />}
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
