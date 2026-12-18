import type { FC } from "react";
import { Button, ToggleButton } from "@heroui/react";
import { Sun, SunDim, X } from "lucide-react";
import { useTranslation } from "react-i18next";

interface CookHeaderProps {
  /** 1-based number of the step shown, and how many there are. */
  current: number;
  total: number;
  /** Whether the browser can keep the screen on; without it there is no toggle. */
  canKeepScreenOn: boolean;
  keepScreenOn: boolean;
  onKeepScreenOnChange: (keepScreenOn: boolean) => void;
  onClose: () => void;
}

/** Close, where we are, and the "keep screen on" toggle. */
export const CookHeader: FC<CookHeaderProps> = ({
  current,
  total,
  canKeepScreenOn,
  keepScreenOn,
  onKeepScreenOnChange,
  onClose,
}) => {
  const { t } = useTranslation("recipe");
  return (
    // Equal side columns keep the step count centred, whether or not the toggle is there
    <header className="grid h-11 grid-cols-[1fr_auto_1fr] items-center gap-2">
      <Button className="justify-self-start" isIconOnly variant="ghost" aria-label={t("cook.leave")} onPress={onClose}>
        <X />
      </Button>
      <span className="hint font-semibold">{t("cook.stepOf", { current, total })}</span>
      <span className="flex justify-end">
        {canKeepScreenOn && (
          <ToggleButton
            size="sm"
            variant="ghost"
            isSelected={keepScreenOn}
            onChange={onKeepScreenOnChange}
            aria-label={t("cook.keepScreenOn")}
          >
            {keepScreenOn ? <Sun /> : <SunDim />}
            {/* On the narrowest phones the label would push the step count off centre; the icon and aria-label stay */}
            <span className="max-[359px]:sr-only">{keepScreenOn ? t("cook.screenOn") : t("cook.screenOff")}</span>
          </ToggleButton>
        )}
      </span>
    </header>
  );
};
