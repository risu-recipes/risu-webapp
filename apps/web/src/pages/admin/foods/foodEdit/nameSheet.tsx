import type { FoodNames } from "@risu/shared/foods/foodData";
import type { FC, FormEvent } from "react";
import type { NameError } from "../utils/foodNamesForm";
import { Button, Form } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { emptyNames, lacksName } from "../utils/foodNamesForm";
import { NameFields } from "./nameFields";

const FORM_ID = "food-names-form";

interface NameSheetProps {
  languageName: string;
  /** Unset when not translated */
  names?: FoodNames;
  /** Cleared on first change */
  error?: NameError;
  onDone: (names: FoodNames) => void;
  onClose: () => void;
}

/** Emptying the name removes the food's translation into this language */
export const NameSheet: FC<NameSheetProps> = ({ languageName, names, error, onDone, onClose }) => {
  const { t } = useTranslation("foods");
  const [draft, setDraft] = useState(() => names ?? emptyNames());
  const [shownError, setShownError] = useState(error);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    // React sees the sheet inside the page form, which would submit too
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
