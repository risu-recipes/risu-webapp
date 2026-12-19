import type { LinkedAccount } from "../../api/auth";
import { describe, expect, it } from "vitest";
import { canUnlink, hasPassword, providerRows } from "./linkedAccounts";

const password: LinkedAccount = { id: "1", providerId: "credential", accountId: "u1" };
const authentik: LinkedAccount = { id: "2", providerId: "authentik", accountId: "sub-1" };
const offered = [
  { id: "authentik", name: "Authentik", icon: "key" },
  { id: "google", name: "Google", icon: "globe" },
];

describe("hasPassword", () => {
  it("is true with a credential account", () => {
    expect(hasPassword([password, authentik])).toBe(true);
    expect(hasPassword([authentik])).toBe(false);
  });
});

describe("providerRows", () => {
  it("lists every offered provider with its link", () => {
    expect(providerRows([password, authentik], offered)).toEqual([
      { id: "authentik", name: "Authentik", account: authentik },
      { id: "google", name: "Google", account: null },
    ]);
  });

  it("keeps a linked provider the instance no longer offers", () => {
    expect(providerRows([authentik], [])).toEqual([{ id: "authentik", name: "authentik", account: authentik }]);
  });

  it("does not list the password as a provider", () => {
    expect(providerRows([password], [])).toEqual([]);
  });
});

describe("canUnlink", () => {
  const instance = { passwordLogin: true, oidcProviders: offered };

  it("needs another way to log in", () => {
    expect(canUnlink([password, authentik], authentik.id, instance)).toBe(true);
    expect(canUnlink([authentik], authentik.id, instance)).toBe(false);
  });

  it("does not count a password while password login is off", () => {
    expect(canUnlink([password, authentik], authentik.id, { ...instance, passwordLogin: false })).toBe(false);
  });

  it("does not count a provider the instance no longer offers, but lets that one go", () => {
    const gone: LinkedAccount = { id: "3", providerId: "gone", accountId: "sub-2" };
    expect(canUnlink([gone, authentik], authentik.id, instance)).toBe(false);
    expect(canUnlink([gone, authentik], gone.id, instance)).toBe(true);
  });
});
