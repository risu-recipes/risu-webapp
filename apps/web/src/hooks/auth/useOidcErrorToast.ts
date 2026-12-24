import { toast } from "@heroui/react";
import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router";
import { i18n } from "@/i18n/i18n";
import { oidcErrorKey } from "@/utils/auth/oidcErrorKey";

const oidcErrorMessage = (code: string) => i18n.t(oidcErrorKey(code));

/**
 * A failed provider login (or link) comes back with `?error=`; this tells it once and drops it from the address.
 * `messageOf` gives the text for a code.
 */
export function useOidcErrorToast(messageOf: (code: string) => string = oidcErrorMessage) {
  const [searchParams, setSearchParams] = useSearchParams();
  const code = searchParams.get("error");
  // The effect may run twice before the address has changed (StrictMode)
  const shownRef = useRef<string | null>(null);

  useEffect(() => {
    if (!code || shownRef.current === code) return;
    shownRef.current = code;
    toast.danger(messageOf(code));
    setSearchParams(
      (params) => {
        params.delete("error");
        params.delete("error_description");
        return params;
      },
      { replace: true }
    );
  }, [code, messageOf, setSearchParams]);
}
