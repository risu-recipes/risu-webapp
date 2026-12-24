import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Navigate } from "react-router";
import { SegmentedControl } from "../../components/segmentedControl/segmentedControl";
import { SubPage } from "../../components/subPage/subPage";
import { useLive } from "../../contexts/liveContext";
import { useCategories } from "../../hooks/useCategories";
import { useFoodIndex } from "../../hooks/useFoodIndex";
import { useStaples } from "../../hooks/useStaples";
import { foodsOf } from "../../utils/foods/foodText";
import { withCategories } from "../../utils/recipeUtils/recipeCategories";
import { FindBar } from "./findBar";
import { FindMenu } from "./findMenu";
import { IngredientPicker } from "./ingredientPicker/ingredientPicker";
import { PickCaption } from "./pickCaption";
import { RecipePicker } from "./recipePicker/recipePicker";
import { useRecipePicks } from "./recipePicker/useRecipePicks";
import { CookMatches } from "./results/cookMatches";
import { FindResults } from "./results/findResults";
import { FoodSummary } from "./results/foodSummary";
import { RecipeSummaryLine } from "./results/recipeSummaryLine";
import { SimilarMatches } from "./results/similarMatches";
import { useButtonLabel } from "./useButtonLabel";
import { useClearPicks } from "./useClearPicks";
import { useFind } from "./useFind";
import { useFindParams } from "./useFindParams";
import { useOfferLabel } from "./useOfferLabel";
import { usePicking } from "./usePicking";

/** "What can I cook?": recipes for the foods at home, or ones like recipes you know. The picker and its results, for someone signed in */
export const WhatCanICook: FC = () => {
  const { t } = useTranslation("find");
  const { params, isResults, set, pick, showResults, change, pickerPath } = useFindParams();
  const { recipes: recipeChanges, membership } = useLive();
  const staples = useStaples();
  const { foods, error: foodsError, retry: retryFoods } = useFoodIndex();
  const categories = useCategories();
  // The staples count as there, and the household decides whose recipes and staples count
  const refreshKey = staples.version + recipeChanges + membership;
  const find = useFind(params, isResults, refreshKey);
  const isFoods = params.start === "foods";
  // A food the list no longer has, or a recipe that is gone, is not something the person sees picked
  const pickedFoods = foods ? foodsOf(foods.byId, params.foods) : undefined;
  const recipePicks = useRecipePicks(params.recipes, { answer: find.foundSimilar, hasFailed: find.error !== undefined, isOpen: !isResults && !isFoods });
  const picked = isFoods ? (pickedFoods?.map((food) => food.id) ?? params.foods) : recipePicks.picked;
  const isChecked = isFoods ? foods !== null || foodsError !== undefined : recipePicks.isChecked;
  const pickedCount = isChecked ? picked.length : undefined;
  const offerLabel = useOfferLabel(params.start);
  const button = useButtonLabel(params.start, pickedCount, find);
  const onPick = usePicking(pick, { foods: (id) => foods !== null && !foods.byId.has(id), recipes: recipePicks.isGone });
  const clear = useClearPicks(params, { set, pick });
  const menu = <FindMenu from={params.from} onFromChange={(from) => set({ from })} foods={foods} staples={staples} clear={isResults ? undefined : { onPress: clear, isDisabled: picked.length === 0 }} />;

  if (isResults) {
    // Nothing picked, or nothing of it is there (an old link to a deleted recipe)
    if (picked.length === 0) return <Navigate to={pickerPath} replace />;
    const key = isFoods ? "have" : "like";
    const offer = find.offer?.from && { label: offerLabel(find.offer), onPress: () => set({ from: "everyone" }) };
    const hasOthers = find.offer?.kind === "showEveryone";
    const closest = isFoods && foods && find.matches && find.matches.closest.length > 0 ? find.matches : undefined;
    return (
      <SubPage title={t("title")} backTo={pickerPath} headerEnd={menu} pageFooter={false}>
        <div className="flex flex-1 flex-col gap-5">
          <FindResults
            summary={isFoods ? <FoodSummary foods={pickedFoods ?? []} /> : <RecipeSummaryLine picked={find.similar?.picked ?? []} />}
            onChange={change}
            count={foods || foodsError !== undefined ? find.count : undefined}
            isCurrent={find.isCurrent}
            error={find.error ?? foodsError}
            onRetry={find.error !== undefined ? find.retry : retryFoods}
            empty={{
              title: t(`${key}.emptyTitle`),
              text: hasOthers ? t("results.othersHave") : t(`${key}.emptyText`),
              announcement: closest ? t("results.foundClosest", { count: closest.closest.length }) : t(`${key}.emptyTitle`),
              offer,
              closest: closest && foods && <CookMatches results={closest} foodsById={foods.byId} have={picked} />,
            }}
          >
            {isFoods
              ? find.matches && foods && <CookMatches results={find.matches} foodsById={foods.byId} have={picked} />
              : find.similar && foods && <SimilarMatches matches={find.similar.matches} foodsById={foods.byId} />}
          </FindResults>
        </div>
      </SubPage>
    );
  }

  return (
    <SubPage
      title={t("title")}
      headerEnd={menu}
      pageFooter={false}
      footer={(
        <FindBar
          caption={<PickCaption start={params.start} count={pickedCount} />}
          {...button}
          onShow={() => showResults(find.offer?.from && { from: find.offer.from })}
        />
      )}
    >
      <div className="flex flex-col gap-3.5">
        <SegmentedControl
          label={t("start.label")}
          options={[{ id: "foods", label: t("start.foods") }, { id: "recipes", label: t("start.recipes") }]}
          value={params.start}
          onChange={(start) => set({ start })}
        />
        {isFoods ? (
          <IngredientPicker foods={foods} error={foodsError} onRetry={retryFoods} picked={params.foods} onPick={(update) => onPick("foods", update)} refreshKey={refreshKey} />
        ) : (
          <RecipePicker
            picked={params.recipes}
            onPick={(update) => onPick("recipes", update)}
            seen={recipePicks.seen.map(withCategories(categories))}
            first={recipePicks.first}
            isChecked={recipePicks.isChecked}
            search={params.search}
            onSearch={(search) => set({ search })}
          />
        )}
      </div>
    </SubPage>
  );
};
