import type { Label, LabelInput } from "@risu/shared/label";
import type { FC, FormEvent } from "react";
import { Button, FieldError, Label as FieldLabel, Form, Input, TextField } from "@heroui/react";
import { labelTextMaxLength } from "@risu/shared/label";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { IconPicker } from "../../../../components/iconPicker/iconPicker";
import { LabelBadge } from "../../../../components/labelBadge/labelBadge";
import { ResponsiveDialog } from "../../../../components/responsiveDialog/responsiveDialog";
import { TintPicker } from "../../../../components/tintPicker/tintPicker";
import { labelIconOptions } from "../../../../utils/recipeUtils/labelVisual";

const FORM_ID = "label-form";

interface LabelSheetProps {
  /** The label to edit; a new one when unset */
  label?: Label;
  isPending: boolean;
  /** Answers whether it was saved; the sheet closes then */
  onSave: (values: LabelInput) => Promise<boolean>;
  onDelete: (label: Label) => void;
  onClose: () => void;
}

/** Sheet to create a label, or to edit or delete an existing one. */
export const LabelSheet: FC<LabelSheetProps> = ({ label, isPending, onSave, onDelete, onClose }) => {
  const { t } = useTranslation(["labels", "common"]);
  const [text, setText] = useState(label?.text ?? "");
  const [color, setColor] = useState<LabelInput["color"]>(label?.color ?? "breakfast");
  const [icon, setIcon] = useState<LabelInput["icon"]>(label?.icon ?? "sparkles");

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isPending) return;
    if (await onSave({ text: text.trim(), color, icon })) onClose();
  };

  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={label ? t("sheet.editTitle") : t("sheet.newTitle")}>
      <ResponsiveDialog.Body>
        <Form id={FORM_ID} className="flex flex-col gap-5" onSubmit={handleSubmit}>
          <TextField fullWidth isRequired maxLength={labelTextMaxLength} value={text} onChange={setText} validate={(value) => (value.trim() ? null : t("sheet.textRequired"))}>
            <FieldLabel>{t("sheet.text")}</FieldLabel>
            <Input placeholder={t("sheet.textPlaceholder")} />
            <FieldError />
          </TextField>
          <div className="flex flex-col gap-2">
            <span className="section-label">{t("sheet.colour")}</span>
            <TintPicker label={t("sheet.colour")} value={color} onChange={setColor} />
          </div>
          <div className="flex flex-col gap-2">
            <span className="section-label">{t("sheet.icon")}</span>
            <IconPicker label={t("sheet.icon")} options={labelIconOptions()} value={icon} onChange={setIcon} columns="grid-cols-4" />
          </div>
          <div className="flex flex-col gap-2">
            <span className="section-label">{t("sheet.preview")}</span>
            <div className="bg-surface-secondary rounded-control flex items-center gap-3 p-3">
              <LabelBadge label={{ id: "preview", position: 0, text: text.trim() || t("sheet.textPlaceholder"), color, icon }} />
              <span className="hint">{t("sheet.previewHint")}</span>
            </div>
          </div>
        </Form>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        {label && (
          <Button variant="danger-soft" className="me-auto" onPress={() => onDelete(label)}>
            {t("sheet.delete")}
          </Button>
        )}
        <Button variant="ghost" onPress={onClose}>
          {t("common:actions.cancel")}
        </Button>
        <Button type="submit" form={FORM_ID} variant="primary" isPending={isPending}>
          {t("sheet.save")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
