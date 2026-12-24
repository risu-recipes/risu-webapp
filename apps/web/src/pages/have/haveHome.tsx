import type { FC } from "react";
import { Card, useOverlayState } from "@heroui/react";
import { Refrigerator } from "lucide-react";
import { useTranslation } from "react-i18next";
import { getCookSuggestions } from "../../api/cook";
import { ChipGroup } from "../../components/chipGroup/chipGroup";
import { Content } from "../../components/layouts/content";
import { RowsLoading } from "../../components/loading/rowsLoading";
import { SectionError } from "../../components/sectionError/sectionError";
import { SegmentedControl } from "../../components/segmentedControl/segmentedControl";
import { useLive } from "../../contexts/liveContext";
import { useAsync } from "../../hooks/useAsync";
import { useCategories } from "../../hooks/useCategories";
import { useFoodIndex } from "../../hooks/useFoodIndex";
import { useStaples } from "../../hooks/useStaples";
import { foodsOf } from "../../utils/foods/foodText";
import { CollectionsChip } from "../collections/collectionsChip";
import { DiscoverLink } from "../discover/discoverLink";
import { ALL_CATEGORIES } from "../home/recipeFilter/filterDisplay";
import { FoodAddChips } from "./foodAddChips";
import { FoodChipInput } from "./foodChipInput";
import { HaveChip } from "./haveChip";
import { HaveResults } from "./haveResults";
import { StaplesLine } from "./staplesLine";
import { StaplesSheet } from "./staplesSheet";
import { useCookResults } from "./useCookResults";
import { useHaveParams } from "./useHaveParams";

/** How many of the most used foods are offered before anything is chosen; after that all of them, in one row */
const popularShown = 8;

/** "What I have": the recipe list for the foods at home (`/?view=have`), for someone signed in */
export const HaveHome: FC = () => {
  const { t } = useTranslation("home");
  const { foods: chosen, scope, category, setFoods, setScope, setCategory } = useHaveParams();
  const { foods, error: foodsError, retry: retryFoods } = useFoodIndex();
  const categories = useCategories();
  const staples = useStaples();
  const { recipes: recipeChanges, membership } = useLive();
  // The foods offered leave the staples out and the results count them as there, so both load again after the
  // staples changed; and when recipes changed, or the household (whose recipes and staples count)
  const popular = useAsync(getCookSuggestions, staples.version + recipeChanges + membership);
  const cook = useCookResults(chosen, scope, category, staples.version + recipeChanges + membership);
  const sheet = useOverlayState();
  const add = (foodId: string) => !chosen.includes(foodId) && setFoods([...chosen, foodId]);
  const popularFoods = foods ? foodsOf(foods.byId, (popular.data?.foodIds ?? []).filter((id) => !chosen.includes(id))) : [];
  const staplesLine = foods && (
    <>
      {staples.error !== undefined && <SectionError variant="plain" message={t("staples.failed")} onRetry={staples.retry} />}
      {staples.staples && <StaplesLine foods={foodsOf(foods.byId, staples.staples.foodIds)} onEdit={sheet.open} />}
    </>
  );

  return (
    <Content pageFooter>
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          {foods ? <FoodChipInput foods={foods} value={chosen} onChange={setFoods} /> : <div className="have-input" aria-hidden />}
        </div>
        <DiscoverLink />
      </div>
      <ChipGroup
        selectionMode="single"
        layout="scroll"
        isLabelHidden
        label={t("categories.label")}
        leading={(
          <>
            <CollectionsChip isSelected={false} />
            <HaveChip isSelected />
          </>
        )}
        options={[{ id: ALL_CATEGORIES, label: t("categories.all") }, ...categories.map((item) => ({ id: item.id, label: item.name }))]}
        value={category ?? ALL_CATEGORIES}
        onChange={(id) => setCategory(id === ALL_CATEGORIES ? null : id)}
      />
      {foodsError !== undefined && <SectionError message={t("have.failed")} onRetry={retryFoods} />}
      {foods && (
        <FoodAddChips
          label={t("have.popular")}
          foods={chosen.length === 0 ? popularFoods.slice(0, popularShown) : popularFoods}
          onAdd={add}
          isRow={chosen.length > 0}
        />
      )}
      {foods && chosen.length === 0 && (
        <>
          {staplesLine}
          <Card className="have-start">
            <span className="have-start__tile" aria-hidden>
              <Refrigerator />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <h2 className="section-title">{t("have.startTitle")}</h2>
              <p className="hint">{t("have.startText")}</p>
            </div>
          </Card>
        </>
      )}
      {foods && chosen.length > 0 && (
        <>
          {staplesLine}
          <SegmentedControl
            label={t("have.scope")}
            options={[{ id: "mine", label: t("have.scopeMine") }, { id: "everyone", label: t("have.scopeEveryone") }]}
            value={scope}
            onChange={setScope}
          />
          {cook.error !== undefined && <SectionError message={t("have.failed")} onRetry={cook.retry} />}
          {cook.results ? (
            <div aria-busy={cook.isLoading} className={cook.isLoading ? "have-results--loading" : undefined}>
              <HaveResults results={cook.results} foodsById={foods.byId} have={chosen} />
            </div>
          ) : (
            cook.error === undefined && <RowsLoading lead="avatar" lines={2} count={4} />
          )}
        </>
      )}
      {sheet.isOpen && foods && staples.staples && (
        <StaplesSheet staples={staples.staples} foods={foods} onSave={staples.save} onClose={sheet.close} />
      )}
    </Content>
  );
};
