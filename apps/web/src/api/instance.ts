import type { instanceSettingsPatchSchema, PublicInstance, setupSchema } from "@risu/shared/instance";
import type { PublicUser } from "@risu/shared/user";
import type { z } from "zod";
import { request } from "./client";

export function getInstance(): Promise<PublicInstance> {
  return request("/instance");
}

export async function setupInstance(input: z.input<typeof setupSchema>): Promise<PublicUser> {
  return (await request<{ user: PublicUser }>("/setup", { method: "POST", body: input })).user;
}

/** Needs the session the setup started */
export async function saveFirstSettings(settings: z.input<typeof instanceSettingsPatchSchema>): Promise<void> {
  await request("/admin/settings", { method: "PATCH", body: settings });
}
