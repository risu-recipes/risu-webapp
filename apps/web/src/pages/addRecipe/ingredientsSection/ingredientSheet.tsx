import type { FC, FormEvent } from "react";
import type { Ingredient } from "../../../models/recipe";
import type { IngredientPlace } from "../utils/ingredientGroups";
import { Button, Card, Form, Input, Label, ListBox, NumberField, Separator, Switch, TextField } from "@heroui/react";
import { withFood } from "@risu/shared/foods/linkRules";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { DecimalInput } from "../../../components/decimalInput/decimalInput";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";
import { NUMBER_FIELD_FORMAT } from "../../../utils/numberUtils";
import { ingredientScales } from "../../../utils/recipeUtils/ingredientAmount";
import { DiscardDialog } from "../discardDialog/discardDialog";
import { numberOrZero } from "../utils/editorInput";
import { isSameIngredient, trimDescription } from "../utils/editorRecipe";
import { FoodNameField } from "./foods/foodNameField";
import { useFoods } from "./foods/foodsContext";
import { FoodSheet } from "./foods/foodSheet";
import { FoodValue } from "./foods/foodValue";
import { renameIngredient } from "./foods/renameIngredient";
import { useFoodLink } from "./foods/useFoodLink";
import { UnitInput } from "./unitInput";

const FORM_ID = "ingredient-form";

interface IngredientSheetProps {
  isOpen: boolean;
  /** Read once; the sheet keeps its own copy until Save */
  initial: Ingredient;
  place: IngredientPlace;
  /** Every change before Save, for the unsaved changes and the backup of the recipe */
  onDraft: (ingredient: Ingredient, to: number) => void;
  /** The ingredient and its place in the group */
  onSave: (ingredient: Ingredient, to: number) => void;
  onDelete: () => void;
  onClose: () => void;
  /** The sheet is off the screen, so the focus can go elsewhere */
  onClosed: () => void;
}

/** Tells when the sheet's content is gone, after its closing animation */
const Closed: FC<{ onClosed: () => void }> = ({ onClosed }) => {
  const latestRef = useRef(onClosed);
  useEffect(() => {
    latestRef.current = onClosed;
  });
  // A moment later: the dialog keeps the focus inside until it is gone
  useEffect(() => () => queueMicrotask(() => latestRef.current()), []);
  return null;
};

/**
 * Everything about one ingredient: amount, unit, name, note, its food and whether it scales. The arrows beside the title
 * move it within its group (dragging needs a mouse, a finger or the keyboard, not a screen reader on a phone). Nothing
 * changes in the recipe before Save, except Delete.
 */
export const IngredientSheet: FC<IngredientSheetProps> = ({ isOpen, initial, place, onDraft, onSave, onDelete, onClose, onClosed }) => {
  const { t } = useTranslation(["editor", "common"]);
  const { foods } = useFoods();
  const [ingredient, setIngredient] = useState(initial);
  const [to, setTo] = useState(place.index);
  const [isNameMissing, setIsNameMissing] = useState(false);
  const [isFoodOpen, setIsFoodOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const link = useFoodLink(ingredient);

  // As of this moment: closing the sheet leaves the field being typed in, whose number arrives just before
  const latestRef = useRef({ ingredient: initial, to: place.index });
  const [isAsking, setIsAsking] = useState(false);

  /** A swipe, Escape or a tap beside the sheet; Cancel discards without a question */
  const dismiss = () => {
    const { ingredient: latest, to: latestTo } = latestRef.current;
    if (latestTo === place.index && isSameIngredient(latest, initial)) onClose();
    else setIsAsking(true);
  };

  const change = (next: Ingredient) => {
    latestRef.current = { ingredient: next, to };
    setIngredient(next);
    setIsNameMissing(false);
    onDraft(next, to);
  };
  const move = (next: number) => {
    latestRef.current = { ingredient, to: next };
    setTo(next);
    onDraft(ingredient, next);
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // The sheet sits inside the recipe's form as far as React is concerned: this must not save the recipe
    event.stopPropagation();
    if (!ingredient.name.trim()) {
      setIsNameMissing(true);
      formRef.current?.querySelector<HTMLInputElement>(".food-name-field__input")?.focus();
      return;
    }
    onSave(trimDescription(ingredient), to);
  };

  const moves = place.count > 1 && (
    <div className="-my-1 flex">
      <Button isIconOnly variant="ghost" aria-label={t("rowMenu.moveUp")} isDisabled={to === 0} onPress={() => move(to - 1)}>
        <ArrowUp />
      </Button>
      <Button isIconOnly variant="ghost" aria-label={t("rowMenu.moveDown")} isDisabled={to === place.count - 1} onPress={() => move(to + 1)}>
        <ArrowDown />
      </Button>
    </div>
  );

  return (
    <>
      <ResponsiveDialog isOpen={isOpen} onOpenChange={(open) => !open && dismiss()} title={t("ingredients.edit")} headerEnd={moves}>
        <ResponsiveDialog.Body>
          <Closed onClosed={onClosed} />
          <Form ref={formRef} id={FORM_ID} validationBehavior="aria" onSubmit={save} className="flex flex-col gap-4">
            <p role="status" className={to === place.index ? "sr-only" : "hint"}>
              {to !== place.index && t("ingredients.position", { position: to + 1, count: place.count })}
            </p>
            <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3">
              <NumberField formatOptions={NUMBER_FIELD_FORMAT} minValue={0} value={ingredient.amount} onChange={(amount) => change({ ...ingredient, amount: numberOrZero(amount) })}>
                <Label>{t("ingredients.amount")}</Label>
                <NumberField.Group>
                  <DecimalInput />
                </NumberField.Group>
              </NumberField>
              <UnitInput label={t("ingredients.unit")} isLabelShown placeholder={t("ingredients.unitPlaceholder")} value={ingredient.unit} onChange={(unit) => change({ ...ingredient, unit })} />
            </div>
            <FoodNameField
              ingredient={ingredient}
              link={link.shown}
              pickedName={link.pickedName}
              label={t("ingredients.name")}
              isLabelShown
              error={isNameMissing ? t("ingredients.nameMissing") : undefined}
              onNameChange={(name) => change(renameIngredient(ingredient, name, foods))}
              onPick={(name, food) => {
                link.setPickedName(name);
                change(withFood({ ...ingredient, name }, food));
              }}
            />
            <TextField value={ingredient.info ?? ""} onChange={(info) => change({ ...ingredient, info })}>
              <Label><Trans t={t} i18nKey="ingredients.noteOptional" components={{ muted: <span className="hint font-normal" /> }} /></Label>
              <Input placeholder={t("ingredients.notePlaceholder")} />
            </TextField>
            <Card className="list-card">
              <ListBox aria-label={t("ingredients.food")}>
                <SettingsRow id="food" title={t("ingredients.food")} end={<FoodValue link={link.shown} />} onPress={() => setIsFoodOpen(true)} />
              </ListBox>
              <Separator />
              <Switch className="switch--row px-5 py-3" isSelected={ingredientScales(ingredient)} onChange={(scales) => change({ ...ingredient, scales })}>
                <Switch.Content>
                  <Switch.Control>
                    <Switch.Thumb />
                  </Switch.Control>
                  <Label className="row-title">{t("ingredients.scales")}</Label>
                </Switch.Content>
              </Switch>
            </Card>
            <Card className="list-card">
              <ListBox aria-label={t("ingredients.delete")}>
                <SettingsRow id="delete" variant="danger" title={t("ingredients.delete")} onPress={onDelete} />
              </ListBox>
            </Card>
          </Form>
        </ResponsiveDialog.Body>
        <ResponsiveDialog.Footer className="footer-split">
          <ResponsiveDialog.Cancel onPress={onClose} />
          <Button type="submit" form={FORM_ID} variant="primary">
            {t("common:actions.save")}
          </Button>
        </ResponsiveDialog.Footer>
      </ResponsiveDialog>
      <DiscardDialog
        isOpen={isAsking}
        onOpenChange={setIsAsking}
        what="ingredient"
        onDiscard={() => {
          setIsAsking(false);
          onClose();
        }}
      />
      {isFoodOpen && (
        <FoodSheet ingredient={ingredient} link={link.now} onChoose={(food) => change(withFood(ingredient, food))} onClose={() => setIsFoodOpen(false)} />
      )}
    </>
  );
};
