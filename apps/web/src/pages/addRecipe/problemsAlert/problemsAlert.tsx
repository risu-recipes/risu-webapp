import type { FC } from "react";
import type { RecipeProblem } from "../utils/validateRecipe";
import { Alert } from "@heroui/react";
import { useTranslation } from "react-i18next";

interface ProblemsAlertProps {
  problems: RecipeProblem[];
}

/** What keeps the recipe from being saved, one line per problem. */
export const ProblemsAlert: FC<ProblemsAlertProps> = ({ problems }) => {
  const { t } = useTranslation("editor");
  return (
    <Alert status="danger" role="alert">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{t("problems.title")}</Alert.Title>
        <Alert.Description>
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
        </Alert.Description>
      </Alert.Content>
    </Alert>
  );
};
