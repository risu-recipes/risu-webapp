import type { ApiKeyScope } from "@risu/shared/apiKey";
import type { FC, FormEvent } from "react";
import { Button, Card, Checkbox, CheckboxGroup, FieldError, Form, Input, Label, ListBox, Select, TextField } from "@heroui/react";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../../contexts/authContext";
import { apiKeyExpiryDays, DEFAULT_KEY_DAYS, defaultKeyScopes, keyResourcesFor, scopeKey, scopeOf, validateKeyForm } from "../../../utils/integrations/apiKeyForm";

interface CreateKeyFormProps {
  isPending: boolean;
  /** Resolves with whether the key was made, which clears the form */
  onCreate: (name: string, scopes: ApiKeyScope[], days: number) => Promise<boolean>;
}

/** Name, permissions and lifetime of a new API key. */
export const CreateKeyForm: FC<CreateKeyFormProps> = ({ isPending, onCreate }) => {
  const { t } = useTranslation("integrations");
  const { isAdmin } = useAuth();
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<ApiKeyScope[]>(defaultKeyScopes);
  const [days, setDays] = useState<number>(DEFAULT_KEY_DAYS);
  const [error, setError] = useState<ReturnType<typeof validateKeyForm>>(null);
  const lifetimeText = (count: number) => (count === 0 ? t("apiKeys.neverExpires") : t("apiKeys.lifetime", { count }));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const found = validateKeyForm(name, scopes, days);
    setError(found);
    if (found) return;
    if (await onCreate(name, scopes, days)) setName("");
  };

  return (
    <Card>
      <Form className="flex flex-col gap-4" validationBehavior="aria" onSubmit={handleSubmit}>
        <TextField fullWidth value={name} onChange={setName} isInvalid={error === "nameRequired" || error === "nameTooLong"}>
          <Label>{t("apiKeys.name")}</Label>
          <Input placeholder={t("apiKeys.namePlaceholder")} />
          <FieldError>{error === "nameRequired" || error === "nameTooLong" ? t(`apiKeys.errors.${error}`) : ""}</FieldError>
        </TextField>
        <CheckboxGroup value={scopes} onChange={(value) => setScopes(value as ApiKeyScope[])} isInvalid={error === "scopesRequired"} aria-label={t("apiKeys.permissions")}>
          <Label>{t("apiKeys.permissions")}</Label>
          {keyResourcesFor(isAdmin).map((resource) => (
            <div key={resource} className="flex items-center justify-between gap-3">
              <span>{t(`apiKeys.resource.${resource}`)}</span>
              <span className="flex gap-4">
                {(["read", "write"] as const).map((access) => (
                  <Checkbox key={access} value={scopeOf(resource, access)} aria-label={t(`apiKeys.scope.${scopeKey(scopeOf(resource, access))}`)}>
                    <Checkbox.Content>
                      <Checkbox.Control>
                        <Checkbox.Indicator />
                      </Checkbox.Control>
                      {t(`apiKeys.access.${access}`)}
                    </Checkbox.Content>
                  </Checkbox>
                ))}
              </span>
            </div>
          ))}
          <FieldError>{error === "scopesRequired" ? t("apiKeys.errors.scopesRequired") : ""}</FieldError>
        </CheckboxGroup>
        <Select fullWidth value={String(days)} onChange={(key) => key && setDays(Number(key))} isInvalid={error === "expiryRequired"}>
          <Label>{t("apiKeys.lifetimeLabel")}</Label>
          <Select.Trigger>
            <Select.Value />
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            <ListBox>
              {apiKeyExpiryDays.map((count) => (
                <ListBox.Item key={count} id={String(count)} textValue={lifetimeText(count)}>
                  {lifetimeText(count)}
                  <ListBox.ItemIndicator />
                </ListBox.Item>
              ))}
            </ListBox>
          </Select.Popover>
          <FieldError>{error === "expiryRequired" ? t("apiKeys.errors.expiryRequired") : ""}</FieldError>
        </Select>
        <Button type="submit" variant="primary" fullWidth isPending={isPending}>
          <Plus />
          {t("apiKeys.submit")}
        </Button>
      </Form>
    </Card>
  );
};
