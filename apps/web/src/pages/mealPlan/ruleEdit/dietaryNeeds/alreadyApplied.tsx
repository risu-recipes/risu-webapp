import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { SectionError } from "@/components/states/sectionError/sectionError";

export interface AppliedLine {
  id: string;
  /** "For Anna:" */
  source: string;
  text: ReactNode;
}

interface AlreadyAppliedProps {
  lines: AppliedLine[];
  /** Given when some could not be loaded */
  onRetry?: () => void;
}

/** What counts without the rule asking for it; nothing when there is none */
export const AlreadyApplied: FC<AlreadyAppliedProps> = ({ lines, onRetry }) => {
  const { t } = useTranslation("mealPlan");
  if (onRetry) return <SectionError variant="plain" onRetry={onRetry} />;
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
