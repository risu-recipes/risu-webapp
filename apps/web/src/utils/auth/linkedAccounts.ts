import type { PublicInstance } from "@risu/shared/instance";
import type { LinkedAccount } from "../../api/auth";

export const PASSWORD_PROVIDER = "credential";

export interface ProviderRow {
  id: string;
  name: string;
  /** The link to this provider, null when the account is not linked to it */
  account: LinkedAccount | null;
}

export const hasPassword = (accounts: LinkedAccount[]): boolean => accounts.some((account) => account.providerId === PASSWORD_PROVIDER);

/** The instance's providers with the account's link to each; a provider that is linked but no longer offered stays listed */
export function providerRows(accounts: LinkedAccount[], offered: PublicInstance["oidcProviders"]): ProviderRow[] {
  const linked = accounts.filter((account) => account.providerId !== PASSWORD_PROVIDER);
  const rows = offered.map((provider) => ({
    id: provider.id,
    name: provider.name,
    account: linked.find((account) => account.providerId === provider.id) ?? null,
  }));
  for (const account of linked) {
    if (!offered.some((provider) => provider.id === account.providerId)) {
      rows.push({ id: account.providerId, name: account.providerId, account });
    }
  }
  return rows;
}

/** A way to log in may go as long as another one stays */
export const canUnlink = (accounts: LinkedAccount[]): boolean => accounts.length > 1;
