import type { FC } from "react";
import { InputOTP } from "@heroui/react";
import { TOTP_LENGTH } from "@/utils/auth/twoFactorCode";

interface CodeInputProps {
  label: string;
  value: string;
  onChange: (code: string) => void;
  /** Runs as soon as the last digit is typed */
  onComplete?: (code: string) => void;
  isDisabled: boolean;
  isInvalid: boolean;
  autoFocus?: boolean;
}

export const CodeInput: FC<CodeInputProps> = ({ label, ...props }) => (
  <InputOTP
    maxLength={TOTP_LENGTH}
    inputMode="numeric"
    autoComplete="one-time-code"
    aria-label={label}
    className="justify-center"
    {...props}
  >
    <InputOTP.Group>
      {Array.from({ length: TOTP_LENGTH }, (_, index) => (
        <InputOTP.Slot key={index} index={index} />
      ))}
    </InputOTP.Group>
  </InputOTP>
);
