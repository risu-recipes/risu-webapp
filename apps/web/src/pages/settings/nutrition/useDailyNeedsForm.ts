import type { DailyNeeds } from "@risu/shared/nutrition/dailyNeeds";
import type { NutritionProfile, NutritionProfileInput } from "@risu/shared/nutrition/profile";
import type { DraftErrors, DraftField, NutritionDraft } from "./nutritionForm";
import { dailyNeeds } from "@risu/shared/nutrition/dailyNeeds";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { removeNutritionProfile, saveNutritionProfile } from "@/api/nutritionProfile";
import { useAuth } from "@/contexts/authContext";
import { storeNutritionProfile } from "@/hooks/useNutritionProfile";
import { useToastAction } from "@/hooks/useToastAction";
import { checkDraft, draftOf } from "./nutritionForm";

/** Which error a change of a draft field clears */
const fieldOf: Partial<Record<keyof NutritionDraft, DraftField>> = {
  formula: "formula",
  birthYear: "birthYear",
  heightCm: "height",
  heightFt: "height",
  heightIn: "height",
  weightKg: "weight",
  weightLb: "weight",
  activity: "activity",
  ownKcal: "ownKcal",
};

/**
 * The daily needs form: the draft, the errors of the last save, the day worked out live while the draft is complete,
 * and saving and removing (both replace the profile every recipe page shows).
 */
export function useDailyNeedsForm(profile: NutritionProfile | null, imperial: boolean) {
  const { t } = useTranslation("settings");
  const { user } = useAuth();
  const [draft, setDraft] = useState(() => draftOf(profile));
  const [errors, setErrors] = useState<DraftErrors>({});
  const { isPending, run } = useToastAction();

  const live = useMemo<{ input: NutritionProfileInput; needs: DailyNeeds } | null>(() => {
    const { input } = checkDraft(draft, imperial);
    return input ? { input, needs: dailyNeeds(input, new Date().getFullYear()) } : null;
  }, [draft, imperial]);

  const change = (patch: Partial<NutritionDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    // The other way's fields are hidden, and its errors with them; they are checked again at the next save
    if (patch.mode !== undefined) return setErrors({});
    const cleared = Object.keys(patch).map((key) => fieldOf[key as keyof NutritionDraft]);
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([field]) => !cleared.includes(field as DraftField))));
  };

  /** Resolves with whether it was saved */
  const save = async (): Promise<boolean> => {
    const checked = checkDraft(draft, imperial);
    if (checked.errors) {
      setErrors(checked.errors);
      return false;
    }
    return run(async () => {
      const saved = await saveNutritionProfile(checked.input);
      if (user) storeNutritionProfile(user.id, saved);
    }, { success: t("nutrition.saved"), failure: t("nutrition.saveFailed") });
  };

  const remove = async (): Promise<boolean> => {
    const removed = await run(async () => {
      await removeNutritionProfile();
      if (user) storeNutritionProfile(user.id, null);
    }, { success: t("nutrition.removed"), failure: t("nutrition.removeFailed") });
    if (removed) {
      setDraft(draftOf(null));
      setErrors({});
    }
    return removed;
  };

  const isDirty = JSON.stringify(draft) !== JSON.stringify(draftOf(profile));
  return { draft, isDirty, errors, live, change, save, remove, isPending };
}
