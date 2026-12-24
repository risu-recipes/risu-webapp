import type { FC, ReactNode } from "react";
import type { useFind } from "./useFind";
import type { useFindParams } from "./useFindParams";
import type { useFoodIndex } from "@/hooks/useFoodIndex";
import { useTranslation } from "react-i18next";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { foodsOf } from "@/utils/foods/foodText";
import { CookMatches } from "./results/cookMatches";
import { FindResults } from "./results/findResults";
import { FoodSummary } from "./results/foodSummary";
import { RecipeSummaryLine } from "./results/recipeSummaryLine";
import { SimilarMatches } from "./results/similarMatches";
import { useOfferLabel } from "./useOfferLabel";

interface ResultsScreenProps {
  address: Pick<ReturnType<typeof useFindParams>, "params" | "set" | "change" | "pickerPath">;
  /** The ids of the picks that are there */
  picked: string[];
  find: ReturnType<typeof useFind>;
  foodIndex: ReturnType<typeof useFoodIndex>;
  menu: ReactNode;
}

/** The recipes for the picks, with the picks above them and a way back to change them */
export const ResultsScreen: FC<ResultsScreenProps> = ({ address: { params, set, change, pickerPath }, picked, find, foodIndex: { foods, error: foodsError, retry: retryFoods }, menu }) => {
  const { t } = useTranslation("find");
  const offerLabel = useOfferLabel(params.start);
  const isFoods = params.start === "foods";
  const key = isFoods ? "have" : "like";
  const offer = find.offer?.from && { label: offerLabel(find.offer), onPress: () => set({ from: "everyone" }) };
  const hasOthers = find.offer?.kind === "showEveryone";
  const closest = isFoods && foods && find.matches && find.matches.closest.length > 0 ? find.matches : undefined;
  return (
    <SubPage title={t("title")} backTo={pickerPath} headerEnd={menu} pageFooter={false}>
      <div className="flex flex-1 flex-col gap-5">
        <FindResults
          summary={isFoods ? <FoodSummary foods={foodsOf(foods?.byId, picked)} /> : <RecipeSummaryLine picked={find.similar?.picked ?? []} />}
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
};
