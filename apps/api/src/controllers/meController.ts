import type { Context } from "hono";
import type { AppContext } from "../context";
import { branding } from "@risu/shared/branding";
import { exportJsonName } from "@risu/shared/export";
import { maxPasswordLength, passwordSchema, preferencesSchema, profileSchema } from "@risu/shared/user";
import { z } from "zod";
import { currentUser } from "../lib/auth/permissions";
import { toPublicUser } from "../lib/auth/publicUser";
import { deleteOwnAccount } from "../lib/auth/selfDelete";
import { setOwnPassword } from "../lib/auth/setOwnPassword";
import { parseJsonBody } from "../lib/http/parseBody";
import { removeAvatar, setAvatar } from "../lib/images/avatars";
import { readUpload } from "../lib/images/readUpload";
import { updatePreferences, updateProfile } from "../lib/me/profile";
import { buildUserExport } from "../lib/me/userExport";
import { zipStream } from "../lib/zip/zipWriter";

const deleteBody = z.strictObject({ password: z.string().max(maxPasswordLength).optional() });
const setPasswordBody = z.strictObject({ newPassword: passwordSchema });

export function getMe() {
  return (c: Context) => c.json({ user: toPublicUser(currentUser(c)) });
}

export function patchPreferences(ctx: AppContext) {
  return async (c: Context) => c.json({ user: updatePreferences(ctx, currentUser(c), preferencesSchema.parse(await parseJsonBody(c))) });
}

export function patchProfile(ctx: AppContext) {
  return async (c: Context) => c.json({ user: updateProfile(ctx, currentUser(c), profileSchema.parse(await parseJsonBody(c))) });
}

export function postDeleteMe(ctx: AppContext) {
  return async (c: Context) => {
    const { password } = deleteBody.parse((await parseJsonBody(c)) ?? {});
    await deleteOwnAccount(ctx, { user: currentUser(c), session: c.get("session"), password, ip: c.get("clientIp") });
    return c.body(null, 204);
  };
}

export function postPassword(ctx: AppContext) {
  return async (c: Context) => {
    const { newPassword } = setPasswordBody.parse(await parseJsonBody(c));
    await setOwnPassword(ctx, { user: currentUser(c), session: c.get("session"), headers: c.req.raw.headers, newPassword });
    return c.body(null, 204);
  };
}

/** The export zip: `export.json` and the pictures it names, streamed from storage as the client reads */
export function getExport(ctx: AppContext) {
  return (c: Context) => {
    const now = new Date();
    const user = currentUser(c);
    const { data, files } = buildUserExport(ctx, user, now);
    const body = zipStream(
      [{ path: exportJsonName, text: JSON.stringify(data, null, 2) }],
      files.map((file) => ({ path: file.path, open: async () => (await ctx.storage.get(file.key))?.body ?? null }))
    );
    return c.body(body, 200, {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${branding.name.toLowerCase()}-export-${user.username}-${now.toISOString().slice(0, 10)}.zip"`,
      "Cache-Control": "no-store",
    });
  };
}

export function putAvatar(ctx: AppContext) {
  return async (c: Context) => c.json({ image: await setAvatar(ctx, currentUser(c).id, await readUpload(c.req.raw, ctx.config.storage.max_upload_mb)) });
}

export function deleteAvatar(ctx: AppContext) {
  return async (c: Context) => {
    await removeAvatar(ctx, currentUser(c).id);
    return c.body(null, 204);
  };
}
