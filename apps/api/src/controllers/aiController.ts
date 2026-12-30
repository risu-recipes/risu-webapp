import type { Context } from "hono";
import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { aiConnectionSchema, aiPlanSchema, aiSettingsSchema } from "@risu/shared/ai";
import { aiActionSchema } from "@risu/shared/aiActions";
import { aiAvailability, requireAi } from "../lib/ai/access";
import { runAction } from "../lib/ai/actions/runAction";
import { answerChat } from "../lib/ai/chat/answerChat";
import { readChatForm } from "../lib/ai/chat/readChatForm";
import { importWithAi } from "../lib/ai/import/importWithAi";
import { readImportForm } from "../lib/ai/import/readImportForm";
import { suggestPlan } from "../lib/ai/plan/suggestPlan";
import { adminAi, connectionFrom, readAiSetup, removeAi, saveAiSettings } from "../lib/ai/settings";
import { currentUser } from "../lib/auth/permissions";
import { parseJsonBody } from "../lib/http/parseBody";
import { createRecipeImporter } from "../lib/imports/fromLink/createRecipeImporter";

export function getAdminAi(ctx: AppContext) {
  return (c: Context) => c.json(adminAi(ctx));
}

export function putAdminAi(ctx: AppContext) {
  return async (c: Context<AppEnv>) => {
    const input = aiSettingsSchema.parse(await parseJsonBody(c));
    // The test question may take minutes, as a server at home loads its model first
    c.env?.answersLate?.();
    return c.json(await saveAiSettings(ctx, input));
  };
}

export function postAiModels(ctx: AppContext) {
  return async (c: Context) => {
    const input = aiConnectionSchema.parse(await parseJsonBody(c));
    return c.json({ models: await ctx.ai.listModels(connectionFrom(input, readAiSetup(ctx)?.connection)) });
  };
}

export function deleteAdminAi(ctx: AppContext) {
  return (c: Context) => {
    removeAi(ctx);
    return c.body(null, 204);
  };
}

export function getAi(ctx: AppContext) {
  return (c: Context) => c.json(aiAvailability(ctx, currentUser(c).id));
}

export function postAiImport(ctx: AppContext) {
  const importer = createRecipeImporter(ctx);
  return async (c: Context<AppEnv>) => {
    const user = currentUser(c);
    // Before reading megabytes of photos
    const reads = requireAi(ctx, user.id);
    const input = await readImportForm(c.req.raw, reads);
    c.env?.answersLate?.();
    return c.json(await importWithAi(ctx, importer, user, input, c.req.raw.signal));
  };
}

export function postAiChat(ctx: AppContext) {
  return async (c: Context<AppEnv>) => {
    const user = currentUser(c);
    const reads = requireAi(ctx, user.id);
    const input = await readChatForm(c.req.raw, reads);
    c.env?.answersLate?.();
    return c.json(await answerChat(ctx, user, input, c.req.raw.signal));
  };
}

export function postAiPlan(ctx: AppContext) {
  return async (c: Context<AppEnv>) => {
    const user = currentUser(c);
    requireAi(ctx, user.id);
    const input = aiPlanSchema.parse(await parseJsonBody(c));
    c.env?.answersLate?.();
    return c.json(await suggestPlan(ctx, user, input, c.req.raw.signal));
  };
}

export function postAiAction(ctx: AppContext) {
  return async (c: Context<AppEnv>) => {
    await runAction(ctx, currentUser(c), aiActionSchema.parse(await parseJsonBody(c)));
    return c.body(null, 204);
  };
}
