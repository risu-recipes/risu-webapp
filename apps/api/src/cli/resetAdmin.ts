import type { AppContext } from "../context";
import { randomBytes } from "node:crypto";
import process from "node:process";
import { maxPasswordLength, minPasswordLength } from "@risu/shared/user";
import { and, asc, eq } from "drizzle-orm";
import { createContext } from "../createContext";
import { closeDatabase } from "../db/connection";
import { DatabaseRefusedError } from "../db/migrate";
import { account, user as userTable } from "../db/schema";
import { isRealUser } from "../lib/auth/account/deletedUser";
import { clearPasswordFailures } from "../lib/auth/password/passwordLockout";
import { disableTwoFactor } from "../lib/auth/password/twoFactor";
import { isRestorePending } from "../lib/backups/restore";
import { loadConfig } from "../lib/config/loadConfig";
import { ConfigError } from "../lib/config/sources";
import { revokeAllGrants } from "../lib/oauth/grants";

export interface CliIo {
  out: (line: string) => void;
  err: (line: string) => void;
  /** All of standard input, for `--password-stdin` */
  readStdin: () => Promise<string>;
}

const usage = `Usage:
  reset-admin                         list the admins
  reset-admin <email>                 set a new random password (printed once), turn off 2FA, sign the account out everywhere
  reset-admin <email> --password-stdin   take the new password from standard input (docker exec -i)
  reset-admin <email> --disable-2fa-only turn off 2FA only, keep the password
  reset-admin --make-admin <email>    make an existing account an admin and lift a ban (when no admin can sign in any more)`;

class UsageError extends Error {}

interface Parsed {
  email?: string;
  makeAdmin: boolean;
  passwordStdin: boolean;
  disable2faOnly: boolean;
  help: boolean;
}

function parseArgs(argv: string[]): Parsed {
  const parsed: Parsed = { makeAdmin: false, passwordStdin: false, disable2faOnly: false, help: false };
  for (const arg of argv) {
    if (arg === "--make-admin") {
      parsed.makeAdmin = true;
    } else if (arg === "--password-stdin") {
      parsed.passwordStdin = true;
    } else if (arg === "--disable-2fa-only") {
      parsed.disable2faOnly = true;
    } else if (arg === "--help" || arg === "-h") {
      parsed.help = true;
    } else if (arg.startsWith("-")) {
      throw new UsageError(`Unknown option ${arg}`);
    } else if (parsed.email) {
      throw new UsageError("Give one email address only");
    } else {
      parsed.email = arg.toLowerCase();
    }
  }
  if (parsed.makeAdmin && !parsed.email) {
    throw new UsageError("--make-admin needs an email address");
  }
  if ((parsed.passwordStdin || parsed.disable2faOnly) && !parsed.email) {
    throw new UsageError("This option needs an email address");
  }
  if (parsed.makeAdmin && (parsed.passwordStdin || parsed.disable2faOnly)) {
    throw new UsageError("--make-admin cannot be combined with the other options");
  }
  if (parsed.passwordStdin && parsed.disable2faOnly) {
    throw new UsageError("--password-stdin and --disable-2fa-only cannot be combined");
  }
  return parsed;
}

function findUserByEmail(ctx: AppContext, email: string) {
  const row = ctx.db.select().from(userTable).where(and(isRealUser, eq(userTable.email, email))).get();
  if (!row) {
    throw new Error(`No account with the email address ${email}`);
  }
  return row;
}

function listAdmins(ctx: AppContext, io: CliIo): void {
  const admins = ctx.db.select().from(userTable).where(and(isRealUser, eq(userTable.role, "admin"))).orderBy(asc(userTable.createdAt)).all();
  if (admins.length === 0) {
    io.out("There is no admin. Promote an account with: reset-admin --make-admin <email>");
    return;
  }
  for (const admin of admins) {
    const flags = [admin.banned ? "banned" : "", admin.twoFactorEnabled ? "2FA on" : ""].filter(Boolean);
    io.out(`${admin.email}${flags.length > 0 ? ` (${flags.join(", ")})` : ""}`);
  }
}

async function readPassword(io: CliIo): Promise<string> {
  const password = (await io.readStdin()).replace(/\r?\n$/, "");
  if (password.length < minPasswordLength || password.length > maxPasswordLength) {
    throw new Error(`The password needs ${minPasswordLength} to ${maxPasswordLength} characters`);
  }
  return password;
}

async function setPassword(ctx: AppContext, userId: string, password: string): Promise<void> {
  const { internalAdapter, password: hasher } = await ctx.auth.$context;
  const hash = await hasher.hash(password);
  const credential = ctx.db.select().from(account).where(and(eq(account.userId, userId), eq(account.providerId, "credential"))).get();
  if (credential) {
    await internalAdapter.updatePassword(userId, hash);
  } else {
    await internalAdapter.linkAccount({ userId, providerId: "credential", accountId: userId, password: hash });
  }
  await internalAdapter.deleteUserSessions(userId);
  // The account may have been taken over, and an AI connected with it
  revokeAllGrants(ctx, userId, "password changed");
}

async function resetPassword(ctx: AppContext, io: CliIo, parsed: Parsed): Promise<void> {
  const target = findUserByEmail(ctx, parsed.email!);
  const generated = parsed.passwordStdin ? undefined : randomBytes(15).toString("base64url");
  const password = generated ?? (await readPassword(io));
  await setPassword(ctx, target.id, password);
  clearPasswordFailures(ctx.db, target.email);
  disableTwoFactor(ctx, target.id);
  ctx.log.info("admin", "reset-admin: set a new password, turned off 2FA, signed the account out and disconnected AI apps", { targetId: target.id, action: "reset_password" });
  io.out(`Password of ${target.email} changed, two-factor authentication is off, all sessions are signed out and connected AIs disconnected.`);
  if (generated) {
    io.out(`New password (shown once): ${generated}`);
  }
  if (!ctx.config.auth.password_login) {
    io.err("Note: auth.password_login is off, so this password cannot be used to sign in.");
  }
  if (target.banned) {
    // --make-admin also promotes, so it is only the way out for someone who is an admin already
    const hint = target.role === "admin" ? ` Lift the ban with: reset-admin --make-admin ${target.email}` : " An admin can lift the ban in the user list.";
    io.err(`Note: ${target.email} is banned and cannot sign in.${hint}`);
  }
}

function disable2faOnly(ctx: AppContext, io: CliIo, parsed: Parsed): void {
  const target = findUserByEmail(ctx, parsed.email!);
  disableTwoFactor(ctx, target.id);
  ctx.log.info("admin", "reset-admin: turned off 2FA", { targetId: target.id, action: "disable_2fa" });
  io.out(`Two-factor authentication of ${target.email} is off.`);
}

function makeAdmin(ctx: AppContext, io: CliIo, parsed: Parsed): void {
  const target = findUserByEmail(ctx, parsed.email!);
  ctx.db
    .update(userTable)
    .set({ role: "admin", banned: false, banReason: null, banExpires: null })
    .where(eq(userTable.id, target.id))
    .run();
  clearPasswordFailures(ctx.db, target.email);
  ctx.log.info("admin", "reset-admin: made the account an admin and lifted any ban", { targetId: target.id, action: "make_admin" });
  io.out(`${target.email} is an admin now and not banned.`);
}

/** The command; returns the exit code. Everything it prints goes through `io`. */
export async function runResetAdmin(argv: string[], ctx: AppContext, io: CliIo): Promise<number> {
  try {
    const parsed = parseArgs(argv);
    if (parsed.help) {
      io.out(usage);
    } else if (parsed.makeAdmin) {
      makeAdmin(ctx, io, parsed);
    } else if (!parsed.email) {
      listAdmins(ctx, io);
    } else if (parsed.disable2faOnly) {
      disable2faOnly(ctx, io, parsed);
    } else {
      await resetPassword(ctx, io, parsed);
    }
    return 0;
  } catch (error) {
    if (error instanceof UsageError) {
      io.err(error.message);
      io.err(usage);
      return 2;
    }
    io.err(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

async function main(): Promise<number> {
  // As in the server: files this makes (the database's journal) are for this account alone
  process.umask(0o077);
  const io: CliIo = {
    out: (line) => process.stdout.write(`${line}\n`),
    err: (line) => console.error(line),
    readStdin: () => Bun.stdin.text(),
  };
  let config;
  try {
    config = loadConfig();
  } catch (error) {
    if (error instanceof ConfigError) {
      io.err(error.message);
      return 1;
    }
    throw error;
  }
  if (isRestorePending(config.storage.database_file)) {
    io.err("A restored backup is about to replace the database. Start the app once, then run this again.");
    return 1;
  }
  let opened;
  try {
    opened = createContext(config, { migrate: false });
  } catch (error) {
    if (error instanceof DatabaseRefusedError) {
      io.err(error.message);
      return 1;
    }
    throw error;
  }
  const { ctx, migration } = opened;
  try {
    if (migration.pending > 0) {
      io.err("The database is not up to date. Start the app once so it can migrate, then run this again.");
      return 1;
    }
    return await runResetAdmin(process.argv.slice(2), ctx, io);
  } finally {
    closeDatabase(ctx.db);
  }
}

if (import.meta.main) {
  process.exit(await main());
}
