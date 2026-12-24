import { maxDisplayNameLength, maxPasswordLength, minPasswordLength } from "@risu/shared/user";
import { i18n } from "../i18n/i18n";

/** Each validator returns an error message, or "" when the value is valid. */

export function validateEmail(email: string): string {
  if (!email) return i18n.t("validation.emailRequired");
  if (!/\S[^\s@]*@\S+\.\S+/.test(email)) return i18n.t("validation.emailInvalid");
  return "";
}

export function validatePassword(password: string): string {
  if (!password) return i18n.t("validation.passwordRequired");
  if (password.length < minPasswordLength) {
    return i18n.t("validation.passwordTooShort", { min: minPasswordLength });
  }
  if (password.length > maxPasswordLength) return i18n.t("validation.tooLong", { max: maxPasswordLength });
  return "";
}

export function validatePasswordConfirmation(
  password: string,
  confirmation: string
): string {
  if (!confirmation) return i18n.t("validation.confirmPassword");
  if (password !== confirmation) return i18n.t("validation.passwordsDoNotMatch");
  return "";
}

/** For names the server cuts off at `max` characters after trimming */
export function validateMaxLength(value: string, max: number): string {
  return value.trim().length > max ? i18n.t("validation.tooLong", { max }) : "";
}

export const hasErrors = (errors: Record<string, string>): boolean =>
  Object.values(errors).some(Boolean);

export type LoginErrors = {
  email: string;
  password: string;
};

export function validateLoginForm(email: string, password: string): LoginErrors {
  return { email: validateEmail(email), password: validatePassword(password) };
}

export type RegisterErrors = LoginErrors & { confirmPassword: string };

export function validateRegisterForm(
  email: string,
  password: string,
  confirmPassword: string
): RegisterErrors {
  return {
    ...validateLoginForm(email, password),
    confirmPassword: validatePasswordConfirmation(password, confirmPassword),
  };
}

export type PasswordChangeErrors = {
  current: string;
  new: string;
  confirm: string;
};

export function validatePasswordChange(
  currentPassword: string,
  newPassword: string,
  confirmPassword: string
): PasswordChangeErrors {
  return {
    current: currentPassword ? "" : i18n.t("validation.currentPasswordRequired"),
    new: validatePassword(newPassword),
    confirm: validatePasswordConfirmation(newPassword, confirmPassword),
  };
}

export type EmailChangeErrors = {
  email: string;
};

export function validateEmailChange(newEmail: string): EmailChangeErrors {
  return { email: validateEmail(newEmail) };
}

export type SignUpErrors = RegisterErrors & { displayName: string };

export function validateSignUpForm(
  displayName: string,
  email: string,
  password: string,
  confirmPassword: string
): SignUpErrors {
  return {
    displayName: displayName.trim() ? validateMaxLength(displayName, maxDisplayNameLength) : i18n.t("validation.nameRequired"),
    ...validateRegisterForm(email, password, confirmPassword),
  };
}

export type ResetPasswordErrors = { password: string; confirmPassword: string };

export function validateResetForm(password: string, confirmPassword: string): ResetPasswordErrors {
  return { password: validatePassword(password), confirmPassword: validatePasswordConfirmation(password, confirmPassword) };
}
