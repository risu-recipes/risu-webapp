import { useTheme } from "@heroui/react";
import { useEffect, useRef } from "react";
import { updatePreferences } from "@/api/me";
import { useAuth } from "@/contexts/authContext";
import { useInstance } from "@/hooks/useInstance";
import { currentLanguage, hasChosenLanguage, i18n, supportedLanguage, toLanguage } from "@/i18n/i18n";
import { browserTimeZone } from "@/utils/timeZones/timeZones";

/**
 * Once signed in, the theme and language saved with the account win over what this device had.
 * Without a language of the account or one chosen on this device, the admin's default language applies
 * (to visitors and new accounts alike), in place of the browser's.
 * An account without a time zone gets this browser's, so a personal meal plan does not run on the server's.
 */
export function useAppliedPreferences() {
  const { user, isLoading, refresh } = useAuth();
  const { instance } = useInstance();
  const { setTheme } = useTheme();
  const theme = user?.theme;
  const locale = user?.locale;
  const userId = user?.id;
  const needsTimeZone = user !== null && user.timezone === null;
  const triedTimeZoneRef = useRef<string | undefined>(undefined);
  const instanceDefault = supportedLanguage(instance?.defaultLanguage);

  useEffect(() => {
    if (theme) setTheme(theme);
  }, [theme, setTheme]);

  useEffect(() => {
    // Until the session is read, an account language may still come
    const language = locale ? toLanguage(locale) : !isLoading && !hasChosenLanguage() ? instanceDefault : null;
    if (language && language !== currentLanguage()) void i18n.changeLanguage(language);
  }, [locale, isLoading, instanceDefault]);

  useEffect(() => {
    // Once per account and page load: a failed save is tried again at the next start, not in a loop
    if (!userId || !needsTimeZone || triedTimeZoneRef.current === userId) return;
    triedTimeZoneRef.current = userId;
    updatePreferences({ timezone: browserTimeZone() }).then(refresh).catch((error: unknown) => console.error(error));
  }, [userId, needsTimeZone, refresh]);
}
