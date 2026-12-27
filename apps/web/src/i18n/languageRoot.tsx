import type { FC, PropsWithChildren } from "react";
import { I18nProvider } from "@heroui/react";
import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import { intlLocale } from "./i18n";

/** Gives react-aria the language; redraws on change so text translated outside React follows */
export const LanguageRoot: FC<PropsWithChildren> = ({ children }) => {
  const { i18n } = useTranslation();
  const locale = intlLocale();
  return (
    <I18nProvider locale={locale}>
      <Fragment key={i18n.resolvedLanguage}>{children}</Fragment>
    </I18nProvider>
  );
};
