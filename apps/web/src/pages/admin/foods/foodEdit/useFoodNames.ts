import type { ApiErrorIssue } from "@risu/shared/errors";
import type { FoodInput } from "@risu/shared/foods/foodApi";
import type { FoodNames } from "@risu/shared/foods/foodData";
import type { ByFoodLanguage, FoodLanguageCode } from "@risu/shared/foods/foodLanguage";
import type { NameError } from "../utils/foodNamesForm";
import { foodLanguages } from "@risu/shared/foods/foodLanguage";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { hasName, lacksName, takenNames, withNames } from "../utils/foodNamesForm";

interface FoodNamesOptions {
  names: ByFoodLanguage<FoodNames>;
  /** The app language, asked for a name when there is none at all */
  language: FoodLanguageCode;
  /** The language whose fields are on the page (a new food); the others open in a sheet */
  inlineLanguage?: FoodLanguageCode;
  onChange: (names: ByFoodLanguage<FoodNames>) => void;
}

export type FoodNamesEditor = ReturnType<typeof useFoodNames>;

/** The food page's names: which language's sheet is open, and what is wrong with the names of which language */
export function useFoodNames({ names, language, inlineLanguage, onChange }: FoodNamesOptions) {
  const { t } = useTranslation("foods");
  const [errors, setErrors] = useState<ByFoodLanguage<NameError>>({});
  const [openLanguage, setOpenLanguage] = useState<FoodLanguageCode>();

  /** Shows the errors and leads to the first: its fields are on the page, or its sheet opens */
  const show = (found: ByFoodLanguage<NameError>) => {
    setErrors(found);
    if (!inlineLanguage || !found[inlineLanguage]) setOpenLanguage(foodLanguages.find((code) => found[code]));
  };

  return {
    names,
    errors,
    inlineLanguage,
    openLanguage,
    open: setOpenLanguage,
    close: () => setOpenLanguage(undefined),
    change: (code: FoodLanguageCode, own: FoodNames) => {
      const next = withNames(names, code, own);
      // The error was about the old names; "no name at all" is answered by a name in any language
      setErrors(({ [code]: _gone, ...rest }) => (hasName(names) ? rest : {}));
      onChange(next);
    },
    /** Whether the names can be saved; shows what is missing otherwise */
    check: (): boolean => {
      const nameless = foodLanguages.filter((code) => names[code] && lacksName(names[code]));
      if (nameless.length > 0) show(Object.fromEntries(nameless.map((code) => [code, { field: "name", message: t("edit.names.nameMissing") }])));
      else if (!hasName(names)) show({ [inlineLanguage ?? language]: { field: "name", message: t("edit.names.required") } });
      else return true;
      return false;
    },
    /** The server refused the names because another food has some of them */
    showTaken: (issues: ApiErrorIssue[], input: FoodInput) => {
      const taken = takenNames(issues, input.names);
      show(Object.fromEntries(foodLanguages.flatMap((code) => (taken[code] ? [[code, { field: taken[code].field, message: t("errors.nameTakenBy", { name: taken[code].name }) }]] : []))));
    },
  };
}
