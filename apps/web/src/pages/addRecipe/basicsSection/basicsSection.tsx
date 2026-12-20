import type { FC } from "react";
import type { RecipeCategory, RecipeDraft } from "../../../models/recipe";
import {
  Card,
  FieldError,
  Input,
  Label,
  TextArea,
  TextField,
} from "@heroui/react";
import { useTranslation } from "react-i18next";
import { ChipGroup } from "../../../components/chipGroup/chipGroup";
import { LanguageSelect } from "../../../components/languageSelect/languageSelect";
import { getCategoryVisual } from "../../../utils/recipeUtils/categoryVisual";
import { tintChipProps } from "../../../utils/recipeUtils/tintChip";
import { VisibilityControl } from "./visibilityControl";

interface BasicsSectionProps {
  recipe: RecipeDraft;
  allCategories: RecipeCategory[];
  /** Why the title can't be saved yet; empty when it is fine. */
  titleError?: string;
  onChange: (patch: Partial<RecipeDraft>) => void;
}

export const BasicsSection: FC<BasicsSectionProps> = ({
  recipe,
  allCategories,
  titleError,
  onChange,
}) => {
  const { t } = useTranslation("editor");
  return (
    <Card>
      <Card.Content className="flex flex-col gap-4">
        <TextField
          isRequired
          isInvalid={!!titleError}
          value={recipe.title}
          onChange={(title) => onChange({ title })}
        >
          <Label>{t("basics.title")}</Label>
          <Input />
          <FieldError>{titleError}</FieldError>
        </TextField>
        <TextField
          value={recipe.description}
          onChange={(description) => onChange({ description })}
        >
          <Label>{t("basics.description")}</Label>
          <TextArea rows={3} />
        </TextField>
        <LanguageSelect
          choice={{
            value: recipe.language,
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
          value={recipe.categoryIds}
          onChange={(categoryIds) => onChange({ categoryIds })}
        />
        <VisibilityControl
          visibility={recipe.visibility}
          onChange={(visibility) => onChange({ visibility })}
        />
      </Card.Content>
    </Card>
  );
};
