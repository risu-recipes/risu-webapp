import type { AdminCategory, CategoryInput } from "@risu/shared/category";
import type { FC, FormEvent } from "react";
import { Button, FieldError, Form, Input, Label, TextField } from "@heroui/react";
import { categoryNameMaxLength } from "@risu/shared/category";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { IconPicker } from "../../../../components/iconPicker/iconPicker";
import { ResponsiveDialog } from "../../../../components/responsiveDialog/responsiveDialog";
import { TintPicker } from "../../../../components/tintPicker/tintPicker";
import { CATEGORY_ICON_KEYS, CATEGORY_ICONS, CATEGORY_TINTS, categoryVisualOf } from "../../../../utils/recipeUtils/categoryVisual";

const FORM_ID = "category-form";
const iconOptions = () => CATEGORY_ICON_KEYS.map((id) => ({ id, icon: CATEGORY_ICONS[id].icon, label: CATEGORY_ICONS[id].label }));

interface CategorySheetProps {
  /** The category to edit; a new one when unset */
  category?: AdminCategory;
  isPending: boolean;
  /** Answers whether it was saved; the sheet closes then */
  onSave: (values: CategoryInput) => Promise<boolean>;
  onDelete: (category: AdminCategory) => void;
  onClose: () => void;
}

/** Sheet to create a category, or to edit or delete an existing one. */
export const CategorySheet: FC<CategorySheetProps> = ({ category, isPending, onSave, onDelete, onClose }) => {
  const { t } = useTranslation(["categories", "common"]);
  const [name, setName] = useState(category?.name ?? "");
  // An icon this app has no button for yet stays as it is until another one is picked
  const [icon, setIcon] = useState<CategoryInput["icon"]>(category?.icon ?? "pot");
  // A new category starts with a colour; an existing one keeps having none
  const [tint, setTint] = useState<CategoryInput["tint"]>(category ? category.tint : "breakfast");
  const visual = categoryVisualOf({ icon, tint });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isPending) return;
    if (await onSave({ name: name.trim(), icon, tint })) onClose();
  };

  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={category ? t("dialog.editTitle") : t("dialog.newTitle")}>
      <ResponsiveDialog.Body>
        <Form id={FORM_ID} className="flex flex-col gap-5" onSubmit={handleSubmit}>
          <div className="flex items-end gap-3">
            <div className="tint-tile" data-tint={tint ?? "neutral"} aria-hidden>
              <visual.icon />
            </div>
            <TextField fullWidth isRequired maxLength={categoryNameMaxLength} value={name} onChange={setName} validate={(value) => (value.trim() ? null : t("dialog.nameRequired"))}>
              <Label>{t("dialog.name")}</Label>
              <Input placeholder={t("dialog.namePlaceholder")} />
              <FieldError />
            </TextField>
          </div>
          <div className="flex flex-col gap-2">
            <span className="section-label">{t("dialog.icon")}</span>
            <IconPicker label={t("dialog.icon")} options={iconOptions()} value={icon} onChange={setIcon} columns="grid-cols-6" />
          </div>
          <div className="flex flex-col gap-2">
            <span className="section-label">{t("dialog.colourWithName", { name: tint ? CATEGORY_TINTS[tint].label : t("dialog.noColour") })}</span>
            <TintPicker label={t("dialog.colour")} value={tint} onChange={setTint} noneLabel={t("dialog.noColour")} />
          </div>
        </Form>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        {category && (
          <Button variant="danger-soft" className="me-auto" onPress={() => onDelete(category)}>
            {t("dialog.delete")}
          </Button>
        )}
        <Button variant="ghost" onPress={onClose}>
          {t("common:actions.cancel")}
        </Button>
        <Button type="submit" form={FORM_ID} variant="primary" isPending={isPending}>
          {t("dialog.save")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
