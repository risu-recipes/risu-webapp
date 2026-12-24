import type { EffectiveTimer, StepTimer } from "@risu/shared/stepTimer";
import type { FC } from "react";
import type { OwnTimerError, OwnTimerMinutes, TimerChoice } from "../utils/stepTimerChoice";
import { Button, Description, Label, NumberField, Radio, RadioGroup } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DecimalInput } from "../../../components/decimalInput/decimalInput";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { useTimerText } from "../../../hooks/useTimerText";
import { NUMBER_FIELD_FORMAT } from "../../../utils/numberUtils";
import { choiceOf, ownMinutesOf, timerOfChoice } from "../utils/stepTimerChoice";

interface StepTimerSheetProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  stepNumber: number;
  timer: StepTimer | undefined;
  /** The times the step's text names */
  found: EffectiveTimer[];
  onApply: (timer: StepTimer | undefined) => void;
}

/** A step's timer: from its text, a time of its own (one time or a range), or none */
export const StepTimerSheet: FC<StepTimerSheetProps> = ({ isOpen, onOpenChange, stepNumber, timer, found, onApply }) => {
  const { t } = useTranslation("editor");
  const text = useTimerText();
  const initialChoice = (): TimerChoice => (choiceOf(timer) === "text" && found.length === 0 ? "own" : choiceOf(timer));
  const [wasOpen, setWasOpen] = useState(isOpen);
  const [choice, setChoice] = useState(initialChoice);
  const [minutes, setMinutes] = useState<OwnTimerMinutes>(() => ownMinutesOf(timer, found));
  const [error, setError] = useState<OwnTimerError | null>(null);

  // Every opening starts from the step as it is now
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      setChoice(initialChoice());
      setMinutes(ownMinutesOf(timer, found));
      setError(null);
    }
  }

  const setMinute = (patch: Partial<OwnTimerMinutes>) => {
    setMinutes({ ...minutes, ...patch });
    setError(null);
  };
  const apply = () => {
    const result = timerOfChoice(choice, minutes, found.length > 0);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    onApply(result.timer);
    onOpenChange(false);
  };

  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("stepTimer.title", { number: stepNumber })}>
      <ResponsiveDialog.Body className="flex flex-col gap-4">
        <RadioGroup aria-label={t("stepTimer.choice")} value={choice} onChange={(value) => setChoice(value as TimerChoice)}>
          {found.length > 0 && (
            <Radio value="text">
              <Radio.Content>
                <Radio.Control>
                  <Radio.Indicator />
                </Radio.Control>
                <Label>{t("stepTimer.textChoice", { times: found.map((time) => text.span(time.seconds, time.maxSeconds)).join(", ") })}</Label>
              </Radio.Content>
              <Description>{t("stepTimer.textHint")}</Description>
            </Radio>
          )}
          <Radio value="own">
            <Radio.Content>
              <Radio.Control>
                <Radio.Indicator />
              </Radio.Control>
              <Label>{t("stepTimer.own")}</Label>
            </Radio.Content>
          </Radio>
          {choice === "own" && (
            <div className="step-timer-own">
              <div className="flex items-center gap-2">
                <NumberField formatOptions={NUMBER_FIELD_FORMAT} minValue={0} value={minutes.from} onChange={(from) => setMinute({ from })} isInvalid={error === "fromMissing" || error === "tooLong"} className="w-20">
                  <Label className="sr-only">{t("stepTimer.from")}</Label>
                  <NumberField.Group>
                    <DecimalInput className="text-center" />
                  </NumberField.Group>
                </NumberField>
                <span aria-hidden="true">{t("stepTimer.toWord")}</span>
                <NumberField formatOptions={NUMBER_FIELD_FORMAT} minValue={0} value={minutes.to} onChange={(to) => setMinute({ to })} isInvalid={error === "toNotLonger"} className="w-20">
                  <Label className="sr-only">{t("stepTimer.to")}</Label>
                  <NumberField.Group>
                    <DecimalInput className="text-center" />
                  </NumberField.Group>
                </NumberField>
                <span className="hint" aria-hidden="true">{t("stepTimer.minutes")}</span>
              </div>
              {error
                ? <p role="alert" className="text-danger text-sm">{t(`stepTimer.errors.${error}`)}</p>
                : <p className="hint text-xs">{t("stepTimer.ownHint")}</p>}
            </div>
          )}
          <Radio value="off">
            <Radio.Content>
              <Radio.Control>
                <Radio.Indicator />
              </Radio.Control>
              <Label>{t("stepTimer.off")}</Label>
            </Radio.Content>
            <Description>{t("stepTimer.offHint")}</Description>
          </Radio>
        </RadioGroup>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer className="footer-split">
        <ResponsiveDialog.Cancel onPress={() => onOpenChange(false)} />
        <Button variant="primary" onPress={apply}>
          {t("stepTimer.done")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
