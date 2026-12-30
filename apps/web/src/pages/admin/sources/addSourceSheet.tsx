import type { FC } from "react";
import type { OnSourceAdded } from "./useAddSource";
import { Button, Description, FieldError, Form, Input, Label, TextField } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { SegmentedControl } from "@/components/fields/segmentedControl/segmentedControl";
import { ApiKeyField } from "./apiKeyField";
import { SourcePreviewCard } from "./sourcePreviewCard";
import { useAddSource } from "./useAddSource";

const FORM_ID = "add-source-form";

interface AddSourceSheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onAdded: OnSourceAdded;
}

export const AddSourceSheet: FC<AddSourceSheetProps> = ({ isOpen, onOpenChange, onAdded }) => {
  const { t } = useTranslation("sources");
  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("add.button")}>
      {isOpen && <AddSourceContent onAdded={onAdded} onCancel={() => onOpenChange(false)} />}
    </ResponsiveDialog>
  );
};

/** Only there while the sheet is open, so a typed API key does not outlive it */
const AddSourceContent: FC<{ onAdded: OnSourceAdded; onCancel: () => void }> = ({ onAdded, onCancel }) => {
  const { t } = useTranslation("sources");
  const form = useAddSource(onAdded);
  const isAddress = form.kind === "address";
  return (
    <>
      <ResponsiveDialog.Body>
        <Form id={FORM_ID} className="flex flex-col gap-4" validationBehavior="aria" onSubmit={(event) => void form.submit(event)}>
          <SegmentedControl
            label={t("add.kind")}
            options={[{ id: "themealdb", label: t("add.theMealDb") }, { id: "address", label: t("add.address") }]}
            value={form.kind}
            onChange={form.changeKind}
            isDisabled={form.isPending}
          />
          {isAddress && (
            <TextField fullWidth value={form.address} onChange={form.setAddress} isInvalid={!!form.errors.address}>
              <Label>{t("add.addressLabel")}</Label>
              <Input inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck="false" placeholder="https://" />
              <Description>{t("add.addressHint")}</Description>
              <FieldError>{form.errors.address}</FieldError>
            </TextField>
          )}
          <ApiKeyField value={form.apiKey} onChange={form.setApiKey} hint={t(isAddress ? "add.addressKeyHint" : "add.theMealDbHint")} error={form.errors.apiKey} />
          {form.preview && <SourcePreviewCard preview={form.preview} />}
        </Form>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <ResponsiveDialog.Cancel onPress={onCancel} />
        <Button type="submit" form={FORM_ID} variant="primary" isPending={form.isPending}>
          {t(isAddress && !form.preview ? "add.check" : "add.button")}
        </Button>
      </ResponsiveDialog.Footer>
    </>
  );
};
