import type { FC } from "react";
import { InputOTP } from "@heroui/react";
import { TOTP_LENGTH } from "@/utils/auth/twoFactorCode";

interface CodeInputProps {
  /** Names the field for screen readers */
  label: string;
  value: string;
  onChange: (code: string) => void;
  /** Runs as soon as the last digit is typed */
  onComplete?: (code: string) => void;
  isDisabled: boolean;
  isInvalid: boolean;
  autoFocus?: boolean;
}

/** The six digits of an authenticator app, a box each. */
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
