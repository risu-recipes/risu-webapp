import type { FC } from "react";
import { Button, Card, Description, Label, ListBox, NumberField, Separator, Switch } from "@heroui/react";
import { ListChecks, Timer } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChipGroup } from "../../../components/chipGroup/chipGroup";
import { DecimalInput } from "../../../components/decimalInput/decimalInput";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";
import { useTimerText } from "../../../hooks/useTimerText";
import { NUMBER_FIELD_FORMAT } from "../../../utils/numberUtils";

const QUICK_MINUTES = [1, 5, 10, 20, 30];
const DEFAULT_MINUTES = 5;
/** A day, the longest a step's timer can run */
const MAX_MINUTES = 24 * 60;

interface CookMenuProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Opens the list of all ingredients; recipes without ingredients have none. */
  onIngredients?: () => void;
  /** 1-based number of the step shown; null on the finished page, which has no step to time */
  stepNumber: number | null;
  onStartTimer: (seconds: number) => void;
  /** Whether the browser can keep the screen on; without it there is no switch */
  canKeepScreenOn: boolean;
  keepScreenOn: boolean;
  onKeepScreenOnChange: (keepScreenOn: boolean) => void;
}

/** The ⋯ of cooking mode: all ingredients, a timer of any length for the step shown, and whether the screen stays on */
export const CookMenu: FC<CookMenuProps> = ({ isOpen, onOpenChange, onIngredients, stepNumber, onStartTimer, canKeepScreenOn, keepScreenOn, onKeepScreenOnChange }) => {
  const { t } = useTranslation("recipe");
  const text = useTimerText();
  const [minutes, setMinutes] = useState(DEFAULT_MINUTES);
  const isValid = Number.isFinite(minutes) && minutes >= 1 && minutes <= MAX_MINUTES;

  const start = () => {
    onStartTimer(Math.round(minutes * 60));
    onOpenChange(false);
  };

  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("cook.more")} isTitleHidden>
      <ResponsiveDialog.Body className="flex flex-col gap-3 pt-2 pb-6">
        {onIngredients && (
          <Card className="list-card">
            <ListBox aria-label={t("sections.ingredients")}>
              <SettingsRow
                id="ingredients"
                icon={<ListChecks />}
                title={t("sections.ingredients")}
                onPress={() => {
                  onOpenChange(false);
                  onIngredients();
                }}
              />
            </ListBox>
          </Card>
        )}
        {stepNumber !== null && (
          <>
            <h2 className="section-label mt-1">{t("timer.menuTitle", { number: stepNumber })}</h2>
            <NumberField formatOptions={NUMBER_FIELD_FORMAT} minValue={1} maxValue={MAX_MINUTES} value={minutes} onChange={setMinutes} className="cook-menu__minutes">
              <Label className="sr-only">{t("timer.minutesField")}</Label>
              <NumberField.Group>
                <NumberField.DecrementButton />
                <DecimalInput className="min-w-0 flex-1 text-center text-xl font-bold" />
                <span className="hint pe-3" aria-hidden="true">{t("timer.minutesUnit")}</span>
                <NumberField.IncrementButton />
              </NumberField.Group>
            </NumberField>
            <ChipGroup
              selectionMode="single"
              layout="even"
              label={t("timer.quickPicks")}
              isLabelHidden
              options={QUICK_MINUTES.map((value) => ({ id: String(value), label: text.duration(value * 60) }))}
              value={String(minutes)}
              onChange={(id) => id && setMinutes(Number(id))}
            />
            <Button variant="primary" fullWidth isDisabled={!isValid} onPress={start}>
              <Timer />
              {t("timer.start", { duration: text.duration(isValid ? Math.round(minutes * 60) : DEFAULT_MINUTES * 60) })}
            </Button>
          </>
        )}
        {stepNumber !== null && canKeepScreenOn && <Separator className="my-1" />}
        {canKeepScreenOn && (
          <Switch className="switch--row" isSelected={keepScreenOn} onChange={onKeepScreenOnChange}>
            <Switch.Content>
              <Switch.Control>
                <Switch.Thumb />
              </Switch.Control>
              <Label>{t("cook.keepScreenOn")}</Label>
            </Switch.Content>
            <Description>{t("timer.keepScreenOnText")}</Description>
          </Switch>
        )}
        {stepNumber !== null && <p className="hint">{t("cook.swipeHint")}</p>}
      </ResponsiveDialog.Body>
    </ResponsiveDialog>
  );
};
