import type { AdminFood } from "@risu/shared/foods/foodApi";
import type { FC } from "react";
import { maxFoodNameLength } from "@risu/shared/foods/foodApi";
import { foodLanguages } from "@risu/shared/foods/foodLanguage";
import { foodLanguageOf } from "@risu/shared/foods/search";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams, useSearchParams } from "react-router";
import { isApiRequestError } from "../../../../api/client";
import { getAdminFood } from "../../../../api/foods";
import { ErrorState } from "../../../../components/errorState/errorState";
import { FormLoading } from "../../../../components/loading/formLoading";
import { NotFound } from "../../../../components/notFound/notFound";
import { SubPage } from "../../../../components/subPage/subPage";
import { useAsync } from "../../../../hooks/useAsync";
import { emptyFoodForm, foodToForm } from "../utils/foodForm";
import { FoodEditForm } from "./foodEditForm";

/**
 * `/admin/foods/:id` changes a food; `/admin/foods/new` adds one. `?name=` fills in the name (from "Not matched yet"
 * or the recipe editor), in `?language=` when given, else in the app language.
 */
export const FoodEdit: FC = () => {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { i18n } = useTranslation();
  const language = foodLanguageOf(i18n.language);
  const load = useCallback(() => (id ? getAdminFood(id) : Promise.resolve(undefined)), [id]);
  const { data, error, isLoading, retry } = useAsync(load);
  // Restoring and resetting answer the food as it is now; the form starts over from it
  const [replaced, setReplaced] = useState<{ food: AdminFood; version: number }>();
  const food = replaced?.food.food.id === id ? replaced?.food : data;

  if (error !== undefined) return isApiRequestError(error) && error.status === 404 ? <NotFound /> : <ErrorState onRetry={retry} />;
  if (isLoading) {
    return (
      <SubPage pageFooter={false} title="" backTo="/admin/foods">
        <FormLoading fields={6} />
      </SubPage>
    );
  }

  const nameLanguage = foodLanguages.find((code) => code === params.get("language")) ?? language;
  // An ingredient name can be longer than a food's name may be
  const initial = food ? foodToForm(food.food) : emptyFoodForm((params.get("name") ?? "").trim().slice(0, maxFoodNameLength), nameLanguage);
  return (
    <FoodEditForm
      key={`${id ?? "new"}:${replaced?.version ?? 0}`}
      food={food}
      initial={initial}
      language={language}
      newIn={food ? undefined : nameLanguage}
      onReplaced={(next) => setReplaced((previous) => ({ food: next, version: (previous?.version ?? 0) + 1 }))}
    />
  );
};
