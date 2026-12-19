import { useTheme } from "@heroui/react";
import { useEffect } from "react";
import { useAuth } from "../contexts/authContext";
import { currentLanguage, hasChosenLanguage, i18n, supportedLanguage, toLanguage } from "../i18n/i18n";
import { useInstance } from "./useInstance";

/**
 * Once signed in, the theme and language saved with the account win over what this device had.
 * Without a language of the account or one chosen on this device, the admin's default language applies
 * (to visitors and new accounts alike), in place of the browser's.
 */
export function useAppliedPreferences() {
  const { user, isLoading } = useAuth();
  const { instance } = useInstance();
  const { setTheme } = useTheme();
  const theme = user?.theme;
  const locale = user?.locale;
  const instanceDefault = supportedLanguage(instance?.defaultLanguage);

  useEffect(() => {
    if (theme) setTheme(theme);
  }, [theme, setTheme]);

  useEffect(() => {
    // Until the session is read, an account language may still come
    const language = locale ? toLanguage(locale) : !isLoading && !hasChosenLanguage() ? instanceDefault : null;
    if (language && language !== currentLanguage()) void i18n.changeLanguage(language);
  }, [locale, isLoading, instanceDefault]);
}
