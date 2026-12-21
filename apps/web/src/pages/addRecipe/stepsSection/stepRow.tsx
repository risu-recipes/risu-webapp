import type { FC, KeyboardEvent, ReactNode } from "react";
import type { Ingredient, Step } from "../../../models/recipe";
import type { StepPictureControls } from "./stepPicture";
import {
  Button,
  Chip,
  CloseButton,
  Dropdown,
  TextArea,
  TextField,
} from "@heroui/react";
import { Link2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { StepNumber } from "../../../components/stepNumber/stepNumber";
import { RowMenu } from "../rowMenu/rowMenu";
import { getLinkableIngredients, ingredientLabel } from "../utils/editorInput";
import { StepPicture } from "./stepPicture";
import { StepTimerChips } from "./stepTimerChips";

interface StepRowProps {
  step: Step;
  /** The drag handle that moves the row */
  handle: ReactNode;
  /** Index within the group, for moving */
  index: number;
  count: number;
  /** Number shown to the user, counted across groups like the recipe view and cook mode */
  number: number;
  /** The recipe's language, for reading the times in the text */
  language: string;
  ingredients: Ingredient[];
  pictures: StepPictureControls;
  onChange: (step: Step) => void;
  onMove: (up: boolean) => void;
  onRemove: () => void;
  onEnter: (e: KeyboardEvent) => void;
}

export const StepRow: FC<StepRowProps> = ({
  step,
  handle,
  index,
  count,
  number,
  language,
  ingredients,
  pictures,
  onChange,
  onMove,
  onRemove,
  onEnter,
}) => {
  const { t } = useTranslation("editor");
  const linkable = getLinkableIngredients(ingredients, step.ingredientRefs);
  const setRefs = (ingredientRefs: string[]) =>
    onChange({ ...step, ingredientRefs });

  return (
    <div className="flex items-start gap-1">
      {/* The number sits above the grip, so the text gets the rest of the width */}
      <div className="flex flex-col items-center gap-1 pt-2.5">
        <StepNumber step={number} />
        {handle}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-start gap-1">
          <TextField
            isRequired
            aria-label={t("steps.stepNumber", { number })}
            className="min-w-0 flex-1"
            value={step.text}
            onChange={(text) => onChange({ ...step, text })}
          >
            <TextArea rows={3} placeholder={t("steps.placeholder")} onKeyDown={onEnter} />
          </TextField>
          <RowMenu
            index={index}
            count={count}
            onMove={onMove}
            onRemove={onRemove}
          />
        </div>
        <div>
          <StepPicture
            src={pictures.srcFor(step.id)}
            stepNumber={number}
            onPick={(file) => pictures.pick(step.id, file)}
            onRemove={() => pictures.remove(step.id)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <StepTimerChips step={step} language={language} stepNumber={number} onChange={onChange} />
          {step.ingredientRefs.map((ref) => (
            <Chip key={ref}>
              <Chip.Label>
                {ingredientLabel(ingredients, ref)}
              </Chip.Label>
              <CloseButton
                aria-label={t("steps.unlinkIngredient")}
                onPress={() => setRefs(step.ingredientRefs.filter((r) => r !== ref))}
              />
            </Chip>
          ))}
          <Dropdown>
            <Button variant="ghost" size="sm" isDisabled={linkable.length === 0}>
              <Link2 />
              {t("steps.linkIngredient")}
            </Button>
            <Dropdown.Popover>
              <Dropdown.Menu
                aria-label={t("steps.linkIngredient")}
                onAction={(key) => setRefs([...step.ingredientRefs, String(key)])}
              >
                {linkable.map((i) => (
                  <Dropdown.Item key={i.id} id={i.id} textValue={i.name}>
                    {i.name}
                  </Dropdown.Item>
                ))}
              </Dropdown.Menu>
            </Dropdown.Popover>
          </Dropdown>
        </div>
      </div>
    </div>
  );
};
