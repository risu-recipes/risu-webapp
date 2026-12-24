import type { CookMatch, CookResults } from "@risu/shared/cook";
import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { FC, ReactNode } from "react";
import { Button, Card } from "@heroui/react";
import { ChevronDown, ChevronUp, Refrigerator } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { PageState } from "../../components/pageState/pageState";
import { useCategories } from "../../hooks/useCategories";
import { HaveRow } from "./haveRow";

interface RowProps {
  foodsById: ReadonlyMap<string, FoodNameEntry>;
  /** The chosen foods, kept in the links to the recipes */
  have: readonly string[];
}

interface HaveResultsProps extends RowProps {
  results: CookResults;
}

/** A card of recipe rows */
const MatchList: FC<RowProps & { matches: CookMatch[]; labelledBy?: string; label?: string }> = ({ matches, labelledBy, label, ...rowProps }) => {
  const categories = useCategories();
  return (
    <Card className="list-card">
      <ul aria-labelledby={labelledBy} aria-label={label}>
        {matches.map((match) => <HaveRow key={match.recipe.id} match={match} categories={categories} {...rowProps} />)}
      </ul>
    </Card>
  );
};

/** A group with its heading ("Ready to cook 2") */
const Group: FC<RowProps & { heading: ReactNode; matches: CookMatch[] }> = ({ heading, ...props }) => {
  const id = useId();
  return (
    <section className="flex flex-col gap-2">
      <h2 id={id} className="section-label">{heading}</h2>
      <MatchList labelledBy={id} {...props} />
    </section>
  );
};

/** The recipes for the chosen foods: ready to cook, one thing missing, and (folded away) two things missing */
export const HaveResults: FC<HaveResultsProps> = ({ results, ...rowProps }) => {
  const { t } = useTranslation("home");
  const [showsTwo, setShowsTwo] = useState(false);
  const { ready, almost, twoMissing } = results;

  if (ready.length + almost.length + twoMissing.length === 0) {
    return <PageState icon={Refrigerator} title={t("have.emptyTitle")}>{t("have.emptyText")}</PageState>;
  }
  const twoLabel = t("have.twoMissing", { count: twoMissing.length });
  return (
    <div className="flex flex-col gap-5">
      {ready.length > 0 && (
        <Group heading={<>{t("have.ready")} <span className="have-count">{ready.length}</span></>} matches={ready} {...rowProps} />
      )}
      {almost.length > 0 && (
        <Group
          heading={<>{t("have.almost")} <span className="have-count">{t("have.almostCount", { count: almost.length })}</span></>}
          matches={almost}
          {...rowProps}
        />
      )}
      {twoMissing.length > 0 && (
        <div className="flex flex-col gap-2">
          <Button variant="outline" fullWidth aria-expanded={showsTwo} onPress={() => setShowsTwo((shows) => !shows)}>
            {showsTwo ? <ChevronUp /> : <ChevronDown />}
            {twoLabel}
          </Button>
          {showsTwo && <MatchList label={twoLabel} matches={twoMissing} {...rowProps} />}
        </div>
      )}
    </div>
  );
};
