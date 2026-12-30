import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";

export interface AppliedLine {
  id: string;
  /** "For Anna:" */
  source: string;
  text: ReactNode;
}

/** What counts without the rule asking for it; nothing when there is none */
export const AlreadyApplied: FC<{ lines: AppliedLine[] }> = ({ lines }) => {
  const { t } = useTranslation("mealPlan");
  return lines.length > 0 && (
    <section className="flex flex-col gap-2">
      <p className="section-label">{t("rules.form.alreadyApplied")}</p>
      <ul className="flex flex-col gap-2 text-sm">
        {lines.map(({ id, source, text }) => (
          <li key={id}>
            {source}
            {" "}
            <span className="text-muted">{text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
};
