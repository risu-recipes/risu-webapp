import type { RecipeCategory, RecipeDraft } from "../../../models/recipe";
import type { RecipePatch } from "../recipeEditor/useRecipeEditor";
import {
  Card,
  FieldError,
  Input,
  Label,
  TextArea,
  TextField,
} from "@heroui/react";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { ChipGroup } from "../../../components/chipGroup/chipGroup";
import { getCategoryVisual } from "../../../utils/recipeUtils/categoryVisual";
import { tintChipProps } from "../../../utils/recipeUtils/tintChip";
import { EditorSection } from "../editorSection/editorSection";
import { TimesFields } from "./timesFields";
import { VisibilityControl } from "./visibilityControl";

interface BasicsSectionProps {
  title: string;
  description: string;
  categoryIds: string[];
  prepTime: number;
  cookingTime: number;
  difficulty: number;
  visibility: RecipeDraft["visibility"];
  allCategories: RecipeCategory[];
  /** Why the title can't be saved yet; empty when it is fine. */
  titleError?: string;
  onChange: (patch: RecipePatch) => void;
}

// Memoized with the fields it shows, so typing elsewhere in the form does not render it again
export const BasicsSection = memo(({
  title,
  description,
  categoryIds,
  prepTime,
  cookingTime,
  difficulty,
  visibility,
  allCategories,
  titleError,
  onChange,
}: BasicsSectionProps) => {
  const { t } = useTranslation("editor");
  return (
    <EditorSection title={t("basics.section")}>
      <Card>
        <Card.Content className="flex flex-col gap-4">
          <TextField
            isRequired
            isInvalid={!!titleError}
            value={title}
            onChange={(title) => onChange({ title })}
          >
            <Label>{t("basics.title")}</Label>
            <Input />
            <FieldError>{titleError}</FieldError>
          </TextField>
          <TextField
            value={description}
            onChange={(description) => onChange({ description })}
          >
            <Label>{t("basics.description")}</Label>
            <TextArea rows={3} className="text-area--grow" />
          </TextField>
          <ChipGroup
            size="sm"
            label={t("basics.categories")}
            options={allCategories.map((category) => {
              const visual = getCategoryVisual([category]);
              return {
                id: category.id,
                label: category.name,
                icon: <visual.icon aria-hidden />,
                chipProps: tintChipProps(visual.tint),
              };
            })}
            value={categoryIds}
            onChange={(categoryIds) => onChange({ categoryIds })}
          />
          <TimesFields prepTime={prepTime} cookingTime={cookingTime} difficulty={difficulty} onChange={onChange} />
          <VisibilityControl
            visibility={visibility}
            onChange={(visibility) => onChange({ visibility })}
          />
        </Card.Content>
      </Card>
    </EditorSection>
  );
});
