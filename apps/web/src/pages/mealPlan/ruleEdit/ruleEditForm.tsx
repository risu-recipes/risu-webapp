import type { Category } from "@risu/shared/category";
import type { Label as RecipeLabel } from "@risu/shared/label";
import type { MealPlanInfo } from "@risu/shared/mealPlan";
import type { FC, FormEvent } from "react";
import type { RuleForm } from "../utils/ruleForm";
import { Button, FieldError, Form, Input, Label, TextField } from "@heroui/react";
import { maxRuleNameLength } from "@risu/shared/mealPlan";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DeleteDialog } from "@/components/dialogs/deleteDialog/deleteDialog";
import { LeaveDialog } from "@/components/dialogs/discardDialog/leaveDialog";
import { ChipGroup } from "@/components/fields/chipGroup/chipGroup";
import { SwitchRow } from "@/components/fields/switchRow/switchRow";
import { ActionFooter } from "@/components/layouts/actionFooter/actionFooter";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { useFormGuard } from "@/hooks/useFormGuard";
import { weekdayName } from "@/utils/dates/dayLabels";
import { categoryOption } from "@/utils/recipeUtils/categoryOption";
import { slotLabel } from "../utils/planEntries";
import { allWeekdays, filterDefaults, hasErrors, isSameRuleForm, previewFilters, validateRuleForm } from "../utils/ruleForm";
import { DaysFilter } from "./daysFilter";
import { DietaryNeedsFilter } from "./dietaryNeeds/dietaryNeedsFilter";
import { DifficultyFilter } from "./difficultyFilter";
import { LabelFilter } from "./labelFilter";
import { RulePreview } from "./rulePreview";
import { TimeFilter } from "./timeFilter";
import { useRuleEditor } from "./useRuleEditor";
import { useRulePreview } from "./useRulePreview";

const FORM_ID = "rule-form";

interface RuleEditFormProps {
  /** Unset for a new rule */
  ruleId: string | undefined;
  initial: RuleForm;
  plan: MealPlanInfo;
  categories: Category[];
  labels: RecipeLabel[];
  /** Set when another member created the rule: their "only mine" is theirs, not the viewer's */
  creator?: { name: string | null };
}

export const RuleEditForm: FC<RuleEditFormProps> = ({ ruleId, initial, plan, categories, labels, creator }) => {
  const { t } = useTranslation(["mealPlan", "common"]);
  const [form, setForm] = useState(initial);
  const [showErrors, setShowErrors] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  // `initial` follows the lists it is made from; what counts is what the form started with
  const [start] = useState(initial);
  const guard = useFormGuard(!isSameRuleForm(form, start));
  const editor = useRuleEditor(ruleId, guard.allowLeaving);
  const matchCount = useRulePreview(previewFilters(form, plan.slots[0]?.id ?? "", ruleId));
  const errors = validateRuleForm(form);
  const update = (patch: Partial<RuleForm>) => setForm((current) => ({ ...current, ...patch }));
  const toNumbers = (ids: string[]) => ids.map(Number);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setShowErrors(true);
    if (!hasErrors(errors)) void editor.save(form);
  };

  const footer = (
    <ActionFooter>
      {ruleId && (
        <Button variant="danger-soft" onPress={() => setIsDeleteOpen(true)}>
          <Trash2 />
          {t("rules.form.delete")}
        </Button>
      )}
      <Button type="submit" form={FORM_ID} variant="primary" className="flex-1" isPending={editor.isPending}>
        {t("rules.form.save")}
      </Button>
    </ActionFooter>
  );

  return (
    <SubPage pageFooter={false} title={t(ruleId ? "rules.form.editTitle" : "rules.form.newTitle")} backTo="/meal-plan/rules" footer={footer}>
      <Form id={FORM_ID} className="flex flex-col gap-6" onSubmit={handleSubmit}>
        <TextField fullWidth maxLength={maxRuleNameLength} value={form.name} onChange={(name) => update({ name })} isInvalid={showErrors && errors.name !== null}>
          <Label>{t("rules.form.name")}</Label>
          <Input placeholder={t("rules.form.namePlaceholder")} />
          <FieldError>{errors.name && t(`rules.form.nameError.${errors.name}`)}</FieldError>
        </TextField>
        <ChipGroup
          label={t("rules.form.slots")}
          options={plan.slots.map((slot) => ({ id: slot.id, label: slotLabel(slot) }))}
          value={form.slotIds}
          onChange={(slotIds) => update({ slotIds })}
          note={showErrors && errors.slots && <p className="text-danger text-sm">{t("rules.form.slotsError")}</p>}
        />
        <ChipGroup
          layout="even"
          label={t("rules.form.weekdays")}
          options={allWeekdays.map((day) => ({ id: String(day), label: weekdayName(day) }))}
          value={form.weekdays.map(String)}
          onChange={(ids) => update({ weekdays: toNumbers(ids) })}
          note={showErrors && errors.weekdays && <p className="text-danger text-sm">{t("rules.form.weekdaysError")}</p>}
        />
        <SwitchRow label={t("rules.form.discover")} description={t("rules.form.discoverHint")} isSelected={form.includeDiscover} onChange={(includeDiscover) => update({ includeDiscover })} />
        <section className="flex flex-col gap-4">
          <div>
            <p className="section-label">{t("rules.form.filters")}</p>
            <p className="hint">{t("rules.form.filtersHint")}</p>
          </div>
          <ChipGroup
            label={t("rules.form.categories")}
            options={categories.map(categoryOption)}
            value={form.categoryIds}
            onChange={(categoryIds) => update({ categoryIds })}
            note={form.categoryIds.length === 0 && <p className="hint">{t("rules.form.allCategories")}</p>}
          />
          <DietaryNeedsFilter rule={form} isShared={plan.household !== null} onChange={update} />
          <LabelFilter labels={labels} labelId={form.labelId} labelScope={form.labelScope} householdName={plan.household?.name ?? null} creator={creator} onChange={update} />
          <TimeFilter value={form.maxTotalMinutes} onChange={(maxTotalMinutes) => update({ maxTotalMinutes })} />
          <DifficultyFilter value={form.maxDifficulty} onChange={(maxDifficulty) => update({ maxDifficulty })} />
          <DaysFilter label={t("rules.form.noRepeat")} value={form.noRepeatDays} initial={filterDefaults.noRepeatDays} onChange={(noRepeatDays) => update({ noRepeatDays })} />
          <DaysFilter label={t("rules.form.notCooked")} value={form.notCookedDays} initial={filterDefaults.notCookedDays} onChange={(notCookedDays) => update({ notCookedDays })} />
        </section>
        <RulePreview matchCount={matchCount} />
      </Form>
      <DeleteDialog isOpen={isDeleteOpen} onClose={() => setIsDeleteOpen(false)} onDelete={editor.remove} title={t("rules.form.deleteTitle", { name: form.name })} description={t("rules.form.deleteDescription")} />
      <LeaveDialog guard={guard} />
    </SubPage>
  );
};
