import type { FC } from "react";
import { Button, Description, FieldError, Form, Input, Label, TextField } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { SegmentedControl } from "@/components/fields/segmentedControl/segmentedControl";
import { ActionFooter } from "@/components/layouts/actionFooter/actionFooter";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { ApiKeyField } from "./apiKeyField";
import { SourcePreviewCard } from "./sourcePreviewCard";
import { useAddSource } from "./useAddSource";

const FORM_ID = "add-source-form";

export const AddSource: FC = () => {
  const { t } = useTranslation("sources");
  const form = useAddSource();
  const isAddress = form.kind === "address";
  return (
    <SubPage
      pageFooter={false}
      title={t("add.button")}
      backTo="/admin/sources"
      footer={(
        <ActionFooter>
          <Button type="submit" form={FORM_ID} variant="primary" fullWidth isPending={form.isPending}>
            {t(isAddress && !form.preview ? "add.check" : "add.button")}
          </Button>
        </ActionFooter>
      )}
    >
      <Form id={FORM_ID} className="flex flex-col gap-6" validationBehavior="aria" onSubmit={(event) => void form.submit(event)}>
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
    </SubPage>
  );
};
