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
import { LanguageSelect } from "../../../components/languageSelect/languageSelect";
import { getCategoryVisual } from "../../../utils/recipeUtils/categoryVisual";
import { tintChipProps } from "../../../utils/recipeUtils/tintChip";
import { VisibilityControl } from "./visibilityControl";

interface BasicsSectionProps {
  title: string;
  description: string;
  language: string;
  categoryIds: string[];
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
  language,
  categoryIds,
  visibility,
  allCategories,
  titleError,
  onChange,
}: BasicsSectionProps) => {
  const { t } = useTranslation("editor");
  return (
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
          <TextArea rows={3} />
        </TextField>
        <LanguageSelect
          choice={{
            value: language,
            onChange: (language) => onChange({ language }),
            label: t("basics.language"),
          }}
        />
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
        <VisibilityControl
          visibility={visibility}
          onChange={(visibility) => onChange({ visibility })}
        />
      </Card.Content>
    </Card>
  );
});
