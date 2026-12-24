import type { FC } from "react";
import { Button, Description, FieldError, InputGroup, Label, TextField } from "@heroui/react";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

interface PasswordFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error: string;
  autoComplete: string;
  /** Help under the field, e.g. the length that is needed */
  description?: string;
  placeholder?: string;
}

/** Password input with a show/hide toggle. */
export const PasswordField: FC<PasswordFieldProps> = ({
  label,
  value,
  onChange,
  error,
  autoComplete,
  description,
  placeholder,
}) => {
  const { t } = useTranslation();
  const [isVisible, setIsVisible] = useState(false);

  return (
    <TextField
      fullWidth
      type={isVisible ? "text" : "password"}
      value={value}
      onChange={onChange}
      isInvalid={!!error}
      autoComplete={autoComplete}
    >
      <Label>{label}</Label>
      <InputGroup fullWidth>
        <InputGroup.Input placeholder={placeholder} />
        <InputGroup.Suffix>
          <Button
            isIconOnly
            size="sm"
            variant="ghost"
            aria-label={isVisible ? t("fields.hidePassword") : t("fields.showPassword")}
            onPress={() => setIsVisible((visible) => !visible)}
          >
            {isVisible ? <EyeOff /> : <Eye />}
          </Button>
        </InputGroup.Suffix>
      </InputGroup>
      {description && <Description>{description}</Description>}
      <FieldError>{error}</FieldError>
    </TextField>
  );
};
