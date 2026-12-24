import type { RecipeDraft, RecipeSource } from "../../../models/recipe";
import type { RecipePatch } from "../recipeEditor/useRecipeEditor";
import { Card, Disclosure } from "@heroui/react";
import { memo, useState } from "react";
import { useTranslation } from "react-i18next";
import { LanguageSelect } from "../../../components/languageSelect/languageSelect";
import { StarRating } from "../../../components/starRating/starRating";
import { nextRating } from "../utils/editorInput";
import { SourcesFields } from "./sourcesFields";

interface DetailsSectionProps {
  language: string;
  rating: RecipeDraft["rating"];
  sources: RecipeSource[];
  /** A refused save found something in here, so it has to be open */
  hasProblem: boolean;
  onChange: (patch: RecipePatch) => void;
}

/** "More details": what most recipes never need to change, closed until it is asked for. */
export const DetailsSection = memo(({ language, rating, sources, hasProblem, onChange }: DetailsSectionProps) => {
  const { t } = useTranslation("editor");
  const [isOpen, setIsOpen] = useState(false);
  const [hadProblem, setHadProblem] = useState(hasProblem);
  if (hasProblem !== hadProblem) {
    setHadProblem(hasProblem);
    if (hasProblem) setIsOpen(true);
  }

  return (
    <Card className="mt-2 gap-0 p-0">
      <Disclosure isExpanded={isOpen} onExpandedChange={setIsOpen}>
        <Disclosure.Heading level={2}>
          <Disclosure.Trigger className="details-toggle">
            <span className="row-title shrink-0">{t("details.title")}</span>
            <span className="hint min-w-0 flex-1 truncate text-end">{t("details.summary")}</span>
            <Disclosure.Indicator className="text-muted ms-0" />
          </Disclosure.Trigger>
        </Disclosure.Heading>
        <Disclosure.Content>
          <Disclosure.Body className="flex flex-col gap-4 px-2 pt-0 pb-2">
            <LanguageSelect choice={{ value: language, onChange: (next) => onChange({ language: next }), label: t("basics.language") }} />
            <div className="flex items-center justify-between">
              <span className="field-label">{t("times.rating")}</span>
              <StarRating value={rating} onChange={(stars) => onChange({ rating: nextRating(rating ?? 0, stars) || null })} />
            </div>
            <SourcesFields sources={sources} onChange={(next) => onChange({ sources: next })} />
          </Disclosure.Body>
        </Disclosure.Content>
      </Disclosure>
    </Card>
  );
});
