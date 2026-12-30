import type { AdminAi, AiConnectionInput, AiSettingsInput } from "@risu/shared/ai";
import type { AppContext, DbConfigCtx } from "../../context";
import type { AiConnection } from "./providers/provider";
import { aiAccessModes, aiMonthlyLimit, aiProviders } from "@risu/shared/ai";
import { shownName } from "@risu/shared/user";
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import { distinct } from "../../db/distinct";
import { aiUsage, aiUsers, user as userTable } from "../../db/schema";
import { decrypt, encrypt } from "../crypto/encryption";
import { CodedHttpException } from "../http/errors";
import { deleteStored, readStored, writeStored } from "../instance/storedValue";
import { ownerColumns } from "../users/owners";
import { checkConnection } from "./checkConnection";
import { usageMonth } from "./usage";

const storedSchema = z.object({
  provider: z.enum(aiProviders),
  sealedKey: z.string().nullable(),
  address: z.string().nullable(),
  model: z.string(),
  readsImages: z.boolean(),
  enabled: z.boolean(),
  access: z.enum(aiAccessModes),
  monthlyLimit: z.number(),
});

export interface AiSetup {
  connection: AiConnection;
  model: string;
  readsImages: boolean;
  enabled: boolean;
  access: z.output<typeof storedSchema>["access"];
  monthlyLimit: number;
}

/** Null until an admin set it up. The key is null when the auth secret changed since */
export function readAiSetup(ctx: DbConfigCtx): AiSetup | null {
  const stored = storedSchema.safeParse(readStored(ctx, "ai")).data;
  if (!stored) {
    return null;
  }
  const { provider, address, sealedKey, ...rest } = stored;
  return { ...rest, connection: { provider, address, apiKey: sealedKey && decrypt(ctx.config.auth.secret, "ai-key", sealedKey) } };
}

/** Known providers do not answer without a key, own servers often have none */
export const hasUsableKey = ({ provider, apiKey }: AiConnection): boolean => provider === "custom" || apiKey !== null;

/** A stored key only goes where it was entered for, so nobody can have it sent to an address of theirs */
export function connectionFrom(input: AiConnectionInput, current: AiConnection | undefined): AiConnection {
  const address = input.provider === "custom" ? input.address!.replace(/\/+$/, "") : null;
  const isSame = current?.provider === input.provider && current.address === address;
  const connection = { provider: input.provider, address, apiKey: input.apiKey ?? (isSame ? current.apiKey : null) };
  if (!hasUsableKey(connection)) {
    throw new CodedHttpException(400, "validation_failed", "Enter the API key", [{ path: ["apiKey"], message: "Enter the API key" }]);
  }
  return connection;
}

export function adminAi(ctx: DbConfigCtx): AdminAi {
  const setup = readAiSetup(ctx);
  const usage = ctx.db
    .select({ ...ownerColumns, requests: aiUsage.requests })
    .from(aiUsage)
    .innerJoin(userTable, eq(userTable.id, aiUsage.userId))
    .where(and(eq(aiUsage.month, usageMonth(ctx)), ne(aiUsage.requests, 0)))
    .orderBy(desc(aiUsage.requests), userTable.name)
    .all();
  const people = ctx.db.select(ownerColumns).from(aiUsers).innerJoin(userTable, eq(userTable.id, aiUsers.userId)).orderBy(userTable.name).all();
  return {
    setup: setup && {
      provider: setup.connection.provider,
      hasKey: setup.connection.apiKey !== null,
      address: setup.connection.address,
      model: setup.model,
      readsImages: setup.readsImages,
      enabled: setup.enabled,
    },
    access: setup?.access ?? "everyone",
    people: people.map((row) => ({ id: row.id, name: shownName(row) })),
    monthlyLimit: setup?.monthlyLimit ?? aiMonthlyLimit.default,
    usage: usage.map((row) => ({ id: row.id, name: shownName(row), requests: row.requests })),
  };
}

/** A changed connection or model has to answer a test question first */
export async function saveAiSettings(ctx: AppContext, input: AiSettingsInput): Promise<AdminAi> {
  const { userIds, model, enabled, access, monthlyLimit } = input;
  const current = readAiSetup(ctx);
  const connection = connectionFrom(input, current?.connection);
  const isTested = current?.model === model && Bun.deepEquals(current.connection, connection);
  const readsImages = isTested ? current.readsImages : (await checkConnection(ctx, connection, model)).readsImages;
  const { apiKey, ...target } = connection;
  ctx.db.transaction((tx) => {
    writeStored({ db: tx }, "ai", { ...target, sealedKey: apiKey && encrypt(ctx.config.auth.secret, "ai-key", apiKey), model, readsImages, enabled, access, monthlyLimit } satisfies z.input<typeof storedSchema>);
    tx.delete(aiUsers).run();
    const known = tx.select({ userId: userTable.id }).from(userTable).where(inArray(userTable.id, distinct(userIds))).all();
    if (known.length > 0) {
      tx.insert(aiUsers).values(known).run();
    }
  });
  return adminAi(ctx);
}

/** Forgets the key and everything set with it; what people used this month stays */
export function removeAi(ctx: DbConfigCtx): void {
  ctx.db.transaction((tx) => {
    deleteStored({ db: tx }, "ai");
    tx.delete(aiUsers).run();
  });
}
