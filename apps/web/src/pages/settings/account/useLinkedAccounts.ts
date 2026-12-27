import { listLinkedAccounts } from "@/api/auth";
import { useAsync } from "@/hooks/useAsync";
import { hasPassword } from "./linkedSignIns/linkedProviders";

export function useLinkedAccounts() {
  const { data: accounts, error, retry, reload } = useAsync(listLinkedAccounts);
  return {
    accounts,
    error,
    retry,
    // An account that logs in through a provider only has no password to change
    withPassword: accounts ? hasPassword(accounts) : false,
    reload,
  };
}
