import type { AppContext } from "../../../context";
import { createSetup, needsSetup } from "./setup";

/** Creates the admin from auth.initial_admin.* when the instance has no user yet; does nothing otherwise */
export async function ensureInitialAdmin(ctx: AppContext): Promise<boolean> {
  const { email, password } = ctx.config.auth.initial_admin;
  if (!email && !password) {
    return false;
  }
  if (!email || !password) {
    ctx.log.warn("config", "auth.initial_admin needs both email and password; ignoring it");
    return false;
  }
  if (!needsSetup(ctx.db)) {
    return false;
  }
  if (!ctx.config.auth.password_login) {
    ctx.log.warn("config", "auth.initial_admin is ignored while auth.password_login is off");
    return false;
  }
  const { user } = await createSetup(ctx).createFirstAdmin({ email, password });
  ctx.log.info("startup", "Created the initial admin account from auth.initial_admin", { userId: user.id, username: user.username });
  return true;
}
