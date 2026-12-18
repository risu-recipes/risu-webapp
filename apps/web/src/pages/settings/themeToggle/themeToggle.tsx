import type { FC } from "react";
import { useTheme } from "@heroui/react";
import { themes } from "@risu/shared/user";
import { useTranslation } from "react-i18next";
import { SegmentedControl } from "../../../components/segmentedControl/segmentedControl";

interface ThemeToggleProps {
  /** Called after a choice, to save it with the account */
  onChanged?: (theme: (typeof themes)[number]) => void;
}

/** System, light or dark: one tap, kept on this device */
export const ThemeToggle: FC<ThemeToggleProps> = ({ onChanged }) => {
  const { t } = useTranslation("settings");
  const { theme, setTheme } = useTheme("system");
  return (
    <SegmentedControl
      label={t("theme.label")}
      options={themes.map((id) => ({ id, label: t(`theme.${id}`) }))}
      value={theme as (typeof themes)[number]}
      onChange={(next) => {
        setTheme(next);
        onChanged?.(next);
      }}
    />
  );
};
