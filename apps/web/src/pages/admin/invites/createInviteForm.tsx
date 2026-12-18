import type { FC, FormEvent } from "react";
import { Button, Card, Form, Label, ListBox, Select } from "@heroui/react";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { EmailField } from "../../../components/emailField/emailField";
import { useInstance } from "../../../hooks/useInstance";
import { DEFAULT_INVITE_DAYS, inviteExpiryDays, validateInviteEmail } from "../../../utils/admin/inviteForm";

interface CreateInviteFormProps {
  isPending: boolean;
  /** Resolves with whether the invite was created, which clears the form */
  onCreate: (email: string, expiresInDays: number) => Promise<boolean>;
}

/** Email (optional) and expiry of a new invite link. */
export const CreateInviteForm: FC<CreateInviteFormProps> = ({ isPending, onCreate }) => {
  const { t } = useTranslation("admin");
  const { instance } = useInstance();
  const [email, setEmail] = useState("");
  const [days, setDays] = useState(DEFAULT_INVITE_DAYS);
  const [error, setError] = useState("");

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const found = validateInviteEmail(email);
    setError(found);
    if (found) return;
    if (await onCreate(email, days)) setEmail("");
  };

  return (
    <Card>
      <Form className="flex flex-col gap-3" validationBehavior="aria" onSubmit={handleSubmit}>
        <EmailField label={t("invites.email")} value={email} onChange={setEmail} error={error} description={instance?.emailEnabled ? t("invites.emailHint") : t("invites.emailHintNoMail")} />
        <Select fullWidth value={String(days)} onChange={(key) => key && setDays(Number(key))}>
          <Label>{t("invites.expires")}</Label>
          <Select.Trigger>
            <Select.Value />
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            <ListBox>
              {inviteExpiryDays.map((count) => (
                <ListBox.Item key={count} id={String(count)} textValue={t("invites.days", { count })}>
                  {t("invites.days", { count })}
                  <ListBox.ItemIndicator />
                </ListBox.Item>
              ))}
            </ListBox>
          </Select.Popover>
        </Select>
        <Button type="submit" variant="primary" fullWidth isPending={isPending}>
          <Plus />
          {t("invites.submit")}
        </Button>
      </Form>
    </Card>
  );
};
