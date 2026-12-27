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
  /** The app language, which a name is asked for in when there is none at all */
  language: FoodLanguageCode;
  /** On the page (new food); others open in a sheet */
  inlineLanguage?: FoodLanguageCode;
  onChange: (names: ByFoodLanguage<FoodNames>) => void;
}

export type FoodNamesEditor = ReturnType<typeof useFoodNames>;

export function useFoodNames({ names, language, inlineLanguage, onChange }: FoodNamesOptions) {
  const { t } = useTranslation("foods");
  const [errors, setErrors] = useState<ByFoodLanguage<NameError>>({});
  const [openLanguage, setOpenLanguage] = useState<FoodLanguageCode>();

  /** Shows errors and leads to the first (field or sheet) */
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
      // "No name at all" is fixed by a name in any language
      setErrors(({ [code]: _gone, ...rest }) => (hasName(names) ? rest : {}));
      onChange(next);
    },
    check: (): boolean => {
      const nameless = foodLanguages.filter((code) => names[code] && lacksName(names[code]));
      if (nameless.length > 0) show(Object.fromEntries(nameless.map((code) => [code, { field: "name", message: t("edit.names.nameMissing") }])));
      else if (!hasName(names)) show({ [inlineLanguage ?? language]: { field: "name", message: t("edit.names.required") } });
      else return true;
      return false;
    },
    showTaken: (issues: ApiErrorIssue[], input: FoodInput) => {
      const taken = takenNames(issues, input.names);
      show(Object.fromEntries(foodLanguages.flatMap((code) => (taken[code] ? [[code, { field: taken[code].field, message: t("errors.nameTakenBy", { name: taken[code].name }) }]] : []))));
    },
  };
}
