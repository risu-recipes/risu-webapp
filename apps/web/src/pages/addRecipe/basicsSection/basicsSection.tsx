import type { FC } from "react";
import type { RecipeCategory, RecipeDraft } from "../../../models/recipe";
import {
  Card,
  FieldError,
  Input,
  Label,
  TextArea,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
} from "@heroui/react";
import { useTranslation } from "react-i18next";
import { LanguageSelect } from "../../../components/languageSelect/languageSelect";
import { inkOn } from "../../../utils/color/contrast";
import { CATEGORY_TINTS, getCategoryVisual, NEUTRAL_TINT_COLOR } from "../../../utils/recipeUtils/categoryVisual";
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
        <div className="flex flex-col gap-2">
          <span className="section-label">{t("basics.categories")}</span>
          <ToggleButtonGroup
            isDetached
            aria-label={t("basics.categories")}
            size="sm"
            selectionMode="multiple"
            className="flex-wrap justify-start"
            selectedKeys={new Set(recipe.categoryIds)}
            onSelectionChange={(keys) =>
              onChange({ categoryIds: Array.from(keys).map(String) })}
          >
            {allCategories.map((category) => {
              const visual = getCategoryVisual([category]);
              return (
                <ToggleButton key={category.id} id={category.id} className="category-chip" data-tint={visual.tint ?? "neutral"} data-ink={inkOn(visual.tint ? CATEGORY_TINTS[visual.tint].color : NEUTRAL_TINT_COLOR)}>
                  <visual.icon aria-hidden />
                  {category.name}
                </ToggleButton>
              );
            })}
          </ToggleButtonGroup>
        </div>
        <VisibilityControl
          visibility={recipe.visibility}
          onChange={(visibility) => onChange({ visibility })}
        />
      </Card.Content>
    </Card>
  );
};
