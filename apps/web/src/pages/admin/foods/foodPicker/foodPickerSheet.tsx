import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { FC } from "react";
import { Card, ListBox, SearchField } from "@heroui/react";
import { foodLanguageOf, foodNameIn, searchFoods } from "@risu/shared/foods/search";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { RowsLoading } from "../../../../components/loading/rowsLoading";
import { ResponsiveDialog } from "../../../../components/responsiveDialog/responsiveDialog";
import { SectionError } from "../../../../components/sectionError/sectionError";
import { useFoodIndex } from "../../../../hooks/useFoodIndex";
import { aisleIcons } from "../../../../utils/foods/aisleIcons";

const RESULT_LIMIT = 30;

interface FoodPickerSheetProps {
  /** A food not to offer, like the one being edited when choosing what it is part of */
  excludeId?: string;
  /** What the search starts with */
  initialText?: string;
  onPick: (food: FoodNameEntry) => void;
  onClose: () => void;
}

/** A sheet that searches every food (in every language, by name and spelling) and gives back the one picked */
export const FoodPickerSheet: FC<FoodPickerSheetProps> = ({ excludeId, initialText = "", onPick, onClose }) => {
  const { t, i18n } = useTranslation("foods");
  const language = foodLanguageOf(i18n.language);
  const [text, setText] = useState(initialText);
  const { foods, error, retry } = useFoodIndex();
  const candidates = useMemo(() => foods?.foods.filter((food) => food.id !== excludeId) ?? [], [foods, excludeId]);
  const found = searchFoods(candidates, text, { language, limit: RESULT_LIMIT, usesOf: (food) => food.uses });

  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={t("picker.title")}>
      <ResponsiveDialog.Body className="flex flex-col gap-3">
        <SearchField fullWidth autoFocus aria-label={t("picker.search")} value={text} onChange={setText}>
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input placeholder={t("picker.search")} />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
        {error !== undefined && <SectionError variant="plain" message={t("picker.failed")} onRetry={retry} />}
        {!foods && error === undefined && <RowsLoading variant="menu" lead="icon" count={3} />}
        {foods && text.trim() !== "" && found.length === 0 && <p className="hint px-1">{t("picker.empty")}</p>}
        {found.length > 0 && (
          <Card className="list-card">
            <ListBox
              aria-label={t("picker.title")}
              onAction={(key) => {
                const food = foods?.byId.get(String(key));
                if (food) onPick(food);
              }}
            >
              {found.map(({ food, alsoKnownAs }) => {
                const Icon = aisleIcons[food.aisle];
                const name = foodNameIn(food, language);
                return (
                  <ListBox.Item key={food.id} id={food.id} textValue={name}>
                    <Icon className="text-muted size-5 shrink-0" aria-hidden />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="row-title truncate">{name}</span>
                      {alsoKnownAs && <span className="hint truncate">{t("picker.alsoKnownAs", { name: alsoKnownAs })}</span>}
                    </span>
                  </ListBox.Item>
                );
              })}
            </ListBox>
          </Card>
        )}
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <ResponsiveDialog.Cancel onPress={onClose} />
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
