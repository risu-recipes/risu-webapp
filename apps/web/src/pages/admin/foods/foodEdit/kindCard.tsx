import type { FoodContent } from "@risu/shared/foods/contents";
import type { AdminFoodSummary, FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { FoodAisle } from "@risu/shared/foods/foodData";
import type { FoodIndex } from "@risu/shared/foods/linkRules";
import type { FC } from "react";
import { Button, Card, Label, ListBox, Select } from "@heroui/react";
import { foodAisles } from "@risu/shared/foods/foodData";
import { foodNameIn } from "@risu/shared/foods/search";
import { X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Section } from "@/components/layouts/section/section";
import { useFoodIndex } from "@/hooks/useFoodIndex";
import { aisleIcons } from "@/utils/foods/aisleIcons";
import { FoodPickerSheet } from "../foodPicker/foodPickerSheet";
import { ContainsField } from "./containsField";

/** From the names list, else as loaded ("Onion (deleted)"), else the id */
function parentNameOf(parent: string | null, foods: FoodIndex<FoodNameEntry> | null, saved: AdminFoodSummary | null, language: string, deleted: (name: string) => string): string | undefined {
  if (!parent) return undefined;
  const listed = foods?.byId.get(parent);
  if (listed) return foodNameIn(listed, language);
  if (saved?.id !== parent) return parent;
  const name = foodNameIn(saved, language);
  return saved.deleted ? deleted(name) : name;
}

interface KindCardProps {
  /** A food cannot be part of itself */
  foodId?: string;
  /** Unset for a food without a name yet */
  foodName?: string;
  parent: string | null;
  /** As loaded, also if deleted (the names list omits those) */
  savedParent: AdminFoodSummary | null;
  aisle: FoodAisle;
  contains: FoodContent[] | null;
  builtInContents: FoodContent[] | null;
  onChange: (patch: { parent?: string | null; aisle?: FoodAisle; contains?: FoodContent[] | null }) => void;
}

export const KindCard: FC<KindCardProps> = ({ foodId, foodName, parent, savedParent, aisle, contains, builtInContents, onChange }) => {
  const { t, i18n } = useTranslation(["foods", "common"]);
  const [isPicking, setIsPicking] = useState(false);
  const { foods } = useFoodIndex();
  const parentName = parentNameOf(parent, foods, savedParent, i18n.language, (name) => t("edit.kind.deletedParent", { name }));
  const parentFood = parent === null ? undefined : (foods?.byId.get(parent) ?? (savedParent?.id === parent ? savedParent : undefined));

  return (
    <Section label={t("edit.kind.title")}>
      <Card>
        <Card.Content className="flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <span id="food-parent-label" className="field-label">{t("edit.kind.parent")}</span>
            <div className="flex items-center gap-2">
              <Button variant="secondary" className="flex-1 justify-start" aria-labelledby="food-parent-label food-parent-value" onPress={() => setIsPicking(true)}>
                <span id="food-parent-value" className={parentName ? "" : "text-muted"}>{parentName ?? t("edit.kind.noParent")}</span>
              </Button>
              {parentName && (
                <Button variant="tertiary" isIconOnly aria-label={t("edit.kind.clearParent", { name: parentName })} onPress={() => onChange({ parent: null })}>
                  <X />
                </Button>
              )}
            </div>
            <p className="hint">{t("edit.kind.parentHint")}</p>
          </div>
          <Select fullWidth value={aisle} onChange={(key) => key && onChange({ aisle: String(key) as FoodAisle })}>
            <Label>{t("edit.kind.aisle")}</Label>
            <Select.Trigger>
              <Select.Value />
              <Select.Indicator />
            </Select.Trigger>
            <Select.Popover>
              <ListBox>
                {foodAisles.map((id) => {
                  const Icon = aisleIcons[id];
                  return (
                    <ListBox.Item key={id} id={id} textValue={t(`common:aisles.${id}`)}>
                      <Icon className="text-muted size-4 shrink-0" aria-hidden />
                      {t(`common:aisles.${id}`)}
                      <ListBox.ItemIndicator />
                    </ListBox.Item>
                  );
                })}
              </ListBox>
            </Select.Popover>
          </Select>
          <ContainsField
            foodName={foodName}
            value={contains}
            builtIn={builtInContents}
            parentContents={parentFood?.contains ?? null}
            parentName={parentName}
            onChange={(next) => onChange({ contains: next })}
          />
        </Card.Content>
      </Card>
      {isPicking && (
        <FoodPickerSheet
          excludeId={foodId}
          onClose={() => setIsPicking(false)}
          onPick={(food) => {
            onChange({ parent: food.id });
            setIsPicking(false);
          }}
        />
      )}
    </Section>
  );
};
