import type { AiAvailability } from "@risu/shared/ai";
import type { z } from "zod";
import type { AppContext, DbConfigCtx } from "../../context";
import type { AiReads } from "./fileParts";
import type { AiQuestion } from "./providers/provider";
import type { AiSetup } from "./settings";
import { eq } from "drizzle-orm";
import { aiUsers } from "../../db/schema";
import { AiError } from "./aiError";
import { adapters } from "./providers/adapters";
import { hasUsableKey, readAiSetup } from "./settings";
import { countRequest, usedRequests } from "./usage";

/** Null when AI is off or this person may not use it */
function setupFor(ctx: DbConfigCtx, userId: string): AiSetup | null {
  const setup = readAiSetup(ctx);
  if (!setup?.enabled || !hasUsableKey(setup.connection)) {
    return null;
  }
  const mayUse = setup.access === "everyone" || ctx.db.select().from(aiUsers).where(eq(aiUsers.userId, userId)).get() !== undefined;
  return mayUse ? setup : null;
}

const readsPdf = ({ connection, readsImages }: AiSetup) => readsImages && adapters[connection.provider].readsPdf;

export function aiAvailability(ctx: DbConfigCtx, userId: string): AiAvailability {
  const setup = setupFor(ctx, userId);
  return setup
    ? { available: true, provider: setup.connection.provider, readsImages: setup.readsImages, readsPdf: readsPdf(setup), monthlyLimit: setup.monthlyLimit, used: usedRequests(ctx, userId) }
    : { available: false };
}

/** Throws `ai_unavailable` */
export function requireAi(ctx: DbConfigCtx, userId: string): AiReads {
  const setup = setupFor(ctx, userId);
  if (!setup) {
    throw new AiError("ai_unavailable");
  }
  return { readsImages: setup.readsImages, readsPdf: readsPdf(setup) };
}

type Ask = <T extends z.ZodType>(question: Pick<AiQuestion, "system" | "messages">, answerSchema: T) => Promise<z.output<T>>;

/**
 * All questions of `work` count as one request, unless it fails. A cancelled one counts, as the provider may have
 * done the work
 */
export async function countedAsOne<R>(ctx: AppContext, userId: string, signal: AbortSignal | undefined, work: (ask: Ask) => Promise<R>): Promise<R> {
  const setup = setupFor(ctx, userId);
  if (!setup) {
    throw new AiError("ai_unavailable");
  }
  // Gone before anything was asked, for example while a page was read
  if (signal?.aborted) {
    throw new AiError("ai_unreachable");
  }
  const takeBack = countRequest(ctx, userId, setup.monthlyLimit);
  try {
    return await work((question, answerSchema) => ctx.ai.ask(setup.connection, setup.model, question, answerSchema, signal));
  } catch (error) {
    if (!signal?.aborted) {
      takeBack();
    }
    throw error;
  }
}
