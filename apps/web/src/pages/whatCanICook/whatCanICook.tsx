import type { FC } from "react";
import { Navigate } from "react-router";
import { useLive } from "@/contexts/liveContext";
import { useFoodIndex } from "@/hooks/useFoodIndex";
import { useStaples } from "@/hooks/useStaples";
import { foodsOf } from "@/utils/foods/foodText";
import { FindMenu } from "./findMenu";
import { PickerScreen } from "./pickerScreen";
import { useRecipePicks } from "./recipePicker/useRecipePicks";
import { ResultsScreen } from "./resultsScreen";
import { useClearPicks } from "./useClearPicks";
import { useFind } from "./useFind";
import { useFindParams } from "./useFindParams";
import { usePicking } from "./usePicking";

/**
 * "What can I cook?": recipes for the foods at home, or ones like recipes you know, for someone signed in. The picker and
 * its results are two screens; what is picked and found lives here, so it stays while going from one to the other.
 */
export const WhatCanICook: FC = () => {
  const address = useFindParams();
  const { params, isResults, set, pick } = address;
  const { recipes: recipeChanges, membership } = useLive();
  const staples = useStaples();
  const foodIndex = useFoodIndex();
  const { foods } = foodIndex;
  // The staples count as there, and the household decides whose recipes and staples count
  const refreshKey = staples.version + recipeChanges + membership;
  const find = useFind(params, isResults, refreshKey);
  const isFoods = params.start === "foods";
  const recipePicks = useRecipePicks(params.recipes, { answer: find.foundSimilar, hasFailed: find.error !== undefined, isOpen: !isResults && !isFoods });
  // A food the list no longer has, or a recipe that is gone, is not something the person sees picked
  const pickedFoods = foods ? foodsOf(foods.byId, params.foods).map((food) => food.id) : params.foods;
  const picked = isFoods ? pickedFoods : recipePicks.picked;
  const isChecked = isFoods ? foods !== null || foodIndex.error !== undefined : recipePicks.isChecked;
  const onPick = usePicking(pick, { foods: (id) => foods !== null && !foods.byId.has(id), recipes: recipePicks.isGone });
  const clear = useClearPicks(params, { set, pick });
  const menu = <FindMenu from={params.from} onFromChange={(from) => set({ from })} foods={foods} staples={staples} clear={isResults ? undefined : { onPress: clear, isDisabled: picked.length === 0 }} />;

  if (!isResults) {
    return <PickerScreen address={address} pickedCount={isChecked ? picked.length : undefined} recipePicks={recipePicks} onPick={onPick} find={find} foodIndex={foodIndex} refreshKey={refreshKey} menu={menu} />;
  }
  // Nothing picked, or nothing of it is there (an old link to a deleted recipe)
  if (picked.length === 0) return <Navigate to={address.pickerPath} replace />;
  return <ResultsScreen address={address} picked={picked} find={find} foodIndex={foodIndex} menu={menu} />;
};
