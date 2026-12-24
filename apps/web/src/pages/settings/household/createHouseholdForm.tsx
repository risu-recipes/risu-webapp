import type { FC, FormEvent } from "react";
import { Button, Card, FieldError, Form, Input, Label, TextField } from "@heroui/react";
import { maxHouseholdNameLength } from "@risu/shared/household";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Notice } from "../../../components/notice/notice";
import { browserTimeZone } from "../../../utils/timeZones/timeZones";
import { useHouseholdActions } from "./useHouseholdActions";

interface CreateHouseholdFormProps {
  onChanged: () => void;
}

/** Starts a household with the person as its manager; its time zone is this browser's until they change it. */
export const CreateHouseholdForm: FC<CreateHouseholdFormProps> = ({ onChanged }) => {
  const { t } = useTranslation("household");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const { isPending, create } = useHouseholdActions(onChanged);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = name.trim();
    setError(trimmed ? "" : t("none.nameRequired"));
    if (trimmed) void create(trimmed, browserTimeZone());
  };

  return (
    <Card>
      <Form className="flex flex-col gap-3.5" validationBehavior="aria" onSubmit={handleSubmit}>
        <TextField fullWidth value={name} onChange={setName} isInvalid={!!error} maxLength={maxHouseholdNameLength}>
          <Label>{t("none.name")}</Label>
          <Input placeholder={t("none.namePlaceholder")} />
          <FieldError>{error}</FieldError>
        </TextField>
        <Notice>{t("planNote")}</Notice>
        <Button type="submit" variant="primary" fullWidth isPending={isPending}>
          {t("none.create")}
        </Button>
      </Form>
    </Card>
  );
};
