import type { InstanceSettings } from "@risu/shared/instance";
import { maxInstanceNameLength } from "@risu/shared/instance";

/** The settings that differ from the saved ones, or null when nothing changed */
export function settingsPatch(saved: InstanceSettings, draft: InstanceSettings): Partial<InstanceSettings> | null {
  const patch: Partial<InstanceSettings> = {};
  const name = draft.instanceName.trim();
  if (name !== saved.instanceName) patch.instanceName = name;
  if (draft.defaultLanguage !== saved.defaultLanguage) patch.defaultLanguage = draft.defaultLanguage;
  if (draft.registration !== saved.registration) patch.registration = draft.registration;
  if (draft.publicContent !== saved.publicContent) patch.publicContent = draft.publicContent;
  return Object.keys(patch).length > 0 ? patch : null;
}

export type SettingsError = "" | "nameRequired" | "nameTooLong";

/** The error of the instance name as a key of `settings:admin.settings.errors`, or "" when fine */
export function validateInstanceName(name: string): SettingsError {
  const length = name.trim().length;
  if (length === 0) return "nameRequired";
  return length > maxInstanceNameLength ? "nameTooLong" : "";
}
