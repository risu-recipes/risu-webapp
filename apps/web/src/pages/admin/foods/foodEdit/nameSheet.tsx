import type { FoodNames } from "@risu/shared/foods/foodData";
import type { FC, FormEvent } from "react";
import type { NameError } from "../utils/foodNamesForm";
import { Button, Form } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "../../../../components/responsiveDialog/responsiveDialog";
import { emptyNames, lacksName } from "../utils/foodNamesForm";
import { NameFields } from "./nameFields";

const FORM_ID = "food-names-form";

interface NameSheetProps {
  languageName: string;
  /** Unset when the food is not translated into the language */
  names?: FoodNames;
  /** What is wrong with the names it opens with; gone with the first change */
  error?: NameError;
  onDone: (names: FoodNames) => void;
  onClose: () => void;
}

/** A sheet with a food's names in one language; emptied, the food is not translated into it any more */
export const NameSheet: FC<NameSheetProps> = ({ languageName, names, error, onDone, onClose }) => {
  const { t } = useTranslation("foods");
  const [draft, setDraft] = useState(() => names ?? emptyNames());
  const [shownError, setShownError] = useState(error);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    // The sheet is inside the page's form for React, which would be sent too
    event.stopPropagation();
    if (lacksName(draft)) return setShownError({ field: "name", message: t("edit.names.nameMissing") });
    onDone(draft);
    onClose();
  };

  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={languageName}>
      <ResponsiveDialog.Body>
        <Form id={FORM_ID} validationBehavior="aria" onSubmit={handleSubmit}>
          <NameFields
            names={draft}
            nameLabel={t("edit.names.name")}
            error={shownError}
            onChange={(next) => {
              setDraft(next);
              setShownError(undefined);
            }}
          />
        </Form>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer className="footer-split">
        <ResponsiveDialog.Cancel onPress={onClose} />
        <Button type="submit" form={FORM_ID} variant="primary">
          {t("edit.names.done")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
