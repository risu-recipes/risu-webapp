/** `?error=` codes of a failed provider login; Better Auth writes its reasons in snake case */
const OIDC_ERROR_KEYS = {
  account_not_linked: "auth:oidcErrors.accountNotLinked",
  signup_disabled: "auth:oidcErrors.signupDisabled",
  REGISTRATION_CLOSED: "auth:errors.registrationRestricted",
  INVITE_REQUIRED: "auth:errors.registrationRestricted",
  BANNED_USER: "auth:errors.userDisabled",
  access_denied: "auth:oidcErrors.cancelled",
  email_not_found: "auth:oidcErrors.emailMissing",
  email_not_verified: "auth:oidcErrors.emailNotVerified",
  state_mismatch: "auth:oidcErrors.expired",
  please_restart_the_process: "auth:oidcErrors.expired",
} as const;

type OidcErrorCode = keyof typeof OIDC_ERROR_KEYS;

const isKnownCode = (code: string): code is OidcErrorCode => Object.hasOwn(OIDC_ERROR_KEYS, code);

/** Unknown codes get a general key */
export function oidcErrorKey(code: string) {
  return isKnownCode(code) ? OIDC_ERROR_KEYS[code] : "auth:oidcErrors.failed";
}
