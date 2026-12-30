import type { FC } from "react";
import type { PlanOptionsState } from "./usePlanOptions";
import { Button, Card } from "@heroui/react";
import { aiPlanDays } from "@risu/shared/ai";
import { addDays } from "@risu/shared/calendarDate";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ChipGroup } from "@/components/fields/chipGroup/chipGroup";
import { NumberRow } from "@/components/fields/numberRow/numberRow";
import { SwitchRow } from "@/components/fields/switchRow/switchRow";
import { InlineLoading } from "@/components/loading/inlineLoading";
import { SectionError } from "@/components/states/sectionError/sectionError";
import { slotLabel } from "@/pages/mealPlan/utils/planEntries";
import { planInChat } from "@/utils/aiChat/chatStore";
import { dayLabel } from "@/utils/dates/dayLabels";
import { useScrollToEnd } from "../useScrollToEnd";

/** Nothing is planned by sending them */
export const PlanOptions: FC<{ state: PlanOptionsState }> = ({ state: { view, rules, request, error, retry, change, setFromScratch } }) => {
  const { t } = useTranslation("ai");
  useScrollToEnd(request !== null);
  if (error !== undefined) return <SectionError onRetry={retry} />;
  if (!view || !rules || !request) return <InlineLoading />;

  const { options, slots } = request;
  const { today } = view.plan;
  const isChosen = ({ date, slotId }: { date: string; slotId: string }) => date >= today && date < addDays(today, options.days) && options.slotIds.includes(slotId);
  const hasOwnNeeds = rules.some(({ diet, avoids }) => diet !== null || avoids.length > 0);

  return (
    <section className="flex flex-1 flex-col justify-end gap-4" aria-label={t("chat.plan.title")}>
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 className="page-title">{t("chat.plan.title")}</h2>
        <Button isIconOnly size="sm" variant="ghost" aria-label={t("chat.plan.close")} onPress={() => planInChat(false)}>
          <X />
        </Button>
      </div>
      <Card className="chat-plan-options">
        <NumberRow label={t("chat.plan.days")} hint={t("chat.plan.from", { day: dayLabel(today) })} value={options.days} max={aiPlanDays} onChange={(days) => change({ days })} />
        <div className="flex flex-col gap-2 px-4 py-3">
          <p className="row-title">{t("chat.plan.meals")}</p>
          <ChipGroup
            isLabelHidden
            label={t("chat.plan.meals")}
            options={slots.map((slot) => ({ id: slot.id, label: slotLabel(slot) }))}
            value={options.slotIds}
            onChange={(ids) => change({ leftOutSlotIds: slots.map(({ id }) => id).filter((id) => !ids.includes(id)) })}
          />
        </div>
        {rules.length > 0 && (
          <SwitchRow
            className="px-4 py-3"
            label={t("chat.plan.rules")}
            description={!options.followRules && hasOwnNeeds && t("chat.plan.rulesOff")}
            isSelected={options.followRules}
            onChange={(followRules) => change({ followRules })}
          />
        )}
        <SwitchRow className="px-4 py-3" label={t("chat.plan.discover")} isSelected={options.includeDiscover} onChange={(includeDiscover) => change({ includeDiscover })} />
        <SwitchRow
          className="px-4 py-3"
          label={t("chat.plan.scratch")}
          description={options.fromScratch
            ? <span className="chat-plan-replaces">{t("chat.plan.replaces", { count: view.entries.filter(isChosen).length })}</span>
            : t("chat.plan.onlyEmpty")}
          isSelected={options.fromScratch}
          onChange={setFromScratch}
        />
      </Card>
    </section>
  );
};
