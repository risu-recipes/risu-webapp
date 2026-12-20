import type { FC } from "react";
import type { RecipeProblem } from "../utils/validateRecipe";
import { useTranslation } from "react-i18next";
import { Notice } from "../../../components/notice/notice";

interface ProblemsAlertProps {
  problems: RecipeProblem[];
}

/** What keeps the recipe from being saved, one line per problem. */
export const ProblemsAlert: FC<ProblemsAlertProps> = ({ problems }) => {
  const { t } = useTranslation("editor");
  return (
    <Notice status="danger" title={t("problems.title")}>
      <ul className="list-disc ps-4">
        {problems.map((problem) => (
          <li key={`${problem.path}-${problem.key}`}>
            {t(`problems.${problem.key}`, {
              field: t(`problems.fields.${problem.field}` as "problems.fields.title", { defaultValue: problem.field }),
              max: problem.max,
              position: problem.position,
            })}
          </li>
        ))}
      </ul>
    </Notice>
  );
};
