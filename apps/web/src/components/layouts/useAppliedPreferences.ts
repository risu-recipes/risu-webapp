import { useTheme } from "@heroui/react";
import { useEffect, useRef } from "react";
import { updatePreferences } from "@/api/me";
import { useAuth } from "@/contexts/authContext";
import { useInstance } from "@/hooks/useInstance";
import { currentLanguage, hasChosenLanguage, i18n, supportedLanguage, toLanguage } from "@/i18n/i18n";
import { browserTimeZone } from "@/utils/timeZones/timeZones";

/**
 * Account theme and language win over the device's. Admin default language replaces the browser's if none is
 * set. An account without a time zone gets the browser's, else meal plans use the server's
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
    // A failed save is retried at the next start, not in a loop
    if (!userId || !needsTimeZone || triedTimeZoneRef.current === userId) return;
    triedTimeZoneRef.current = userId;
    updatePreferences({ timezone: browserTimeZone() }).then(refresh).catch((error: unknown) => console.error(error));
  }, [userId, needsTimeZone, refresh]);
}
