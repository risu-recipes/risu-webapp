import type { FC, PropsWithChildren, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { LanguageSelect } from "@/components/fields/languageSelect/languageSelect";
import { useInstance } from "@/hooks/useInstance";

interface AuthPageProps {
  /** The heading; without one the instance name is the heading (the login page) */
  title?: string;
  text?: string;
  /** Shown at the bottom of the page */
  footer?: ReactNode;
  /** A language select in the corner, for the pages people see before they chose a language */
  withLanguage?: boolean;
  /** Replaces logo, name, heading and text (the pages an AI app connects through show both sides) */
  header?: ReactNode;
}

/** The frame of the pages before the app: logo, instance name, heading and the form */
export const AuthPage: FC<PropsWithChildren<AuthPageProps>> = ({ title, text, footer, withLanguage, header, children }) => {
  const { t } = useTranslation();
  const { instance } = useInstance();
  const name = instance?.instanceName ?? t("appName");
  const NameTag = title ? "p" : "h1";

  return (
    <div className={`auth-page relative mx-auto flex min-h-dvh w-full max-w-sm flex-col gap-5 px-5 pb-8 ${header ? "pt-8" : "pt-16"}`}>
      {withLanguage && <LanguageSelect className="absolute top-3 right-4 w-40" />}
      {header ?? (
        <div className="flex flex-col items-center gap-2.5 text-center">
          <img src="/logo.svg" alt="" className="size-14" />
          <NameTag className="section-title">{name}</NameTag>
          {title && <h1 className="hero-title mt-2">{title}</h1>}
          {text && <p className="text-muted">{text}</p>}
        </div>
      )}
      {children}
      {footer && <div className="hint mt-auto flex flex-col items-center gap-2.5 text-center">{footer}</div>}
    </div>
  );
};
