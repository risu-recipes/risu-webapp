import type { PublicInstance } from "@risu/shared/instance";
import type { PublicUser } from "@risu/shared/user";
import { request } from "./client";

export interface FirstAdminInput {
  email: string;
  password: string;
  displayName?: string;
  username?: string;
}

export function getInstance(): Promise<PublicInstance> {
  return request("/instance");
}

/** Creates the first account, an admin, and signs it in */
export async function setupInstance(input: FirstAdminInput): Promise<PublicUser> {
  return (await request<{ user: PublicUser }>("/setup", { method: "POST", body: input })).user;
}

export interface FirstSettings {
  instanceName: string;
  defaultLanguage: string;
}

/** The new admin names the instance right after the setup; needs the session the setup started */
export async function saveFirstSettings(settings: FirstSettings): Promise<void> {
  await request("/admin/settings", { method: "PATCH", body: settings });
}
