import type { AreaAccess } from "@risu/shared/mcpAccess";
import { accessAreas } from "@risu/shared/mcpAccess";

/** `read` and `write` give every area that level; anything else is `custom` */
export const accessPresets = ["read", "write", "custom"] as const;
export type AccessPreset = (typeof accessPresets)[number];

/** Which preset an access is. The admin area does not count: no preset gives it. */
export function presetOf(access: AreaAccess): AccessPreset {
  return (["read", "write"] as const).find((level) => accessAreas.every((area) => access[area] === level)) ?? "custom";
}

/** The access with every area at one level; the admin area stays as it was chosen */
export function withPreset(access: AreaAccess, level: Exclude<AccessPreset, "custom">): AreaAccess {
  return { ...access, ...Object.fromEntries(accessAreas.map((area) => [area, level])) };
}
