import { useTheme } from "@heroui/react";
import { useEffect } from "react";
import { useAuth } from "../contexts/authContext";
import { currentLanguage, i18n, toLanguage } from "../i18n/i18n";

/**
 * Once signed in, the theme and language saved with the account win over what this device had.
 * A language the account never chose stays as the device has it.
 */
export function useAppliedPreferences() {
  const { user } = useAuth();
  const { setTheme } = useTheme();
  const theme = user?.theme;
  const locale = user?.locale;

  useEffect(() => {
    if (theme) setTheme(theme);
  }, [theme, setTheme]);

  useEffect(() => {
    if (locale && toLanguage(locale) !== currentLanguage()) void i18n.changeLanguage(toLanguage(locale));
  }, [locale]);
}
