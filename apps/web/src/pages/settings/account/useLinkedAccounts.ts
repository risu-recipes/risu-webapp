import { useState } from "react";
import { listLinkedAccounts } from "../../../api/auth";
import { useAsync } from "../../../hooks/useAsync";
import { hasPassword } from "../../../utils/auth/linkedAccounts";

/** The account's ways to log in, with whether one is a password, and a way to load them again after a change. */
export function useLinkedAccounts() {
  const [version, setVersion] = useState(0);
  const { data: accounts, error, retry } = useAsync(listLinkedAccounts, version);
  return {
    accounts,
    error,
    retry,
    // An account that logs in through a provider only has no password to change
    withPassword: accounts ? hasPassword(accounts) : false,
    reload: () => setVersion((count) => count + 1),
  };
}
