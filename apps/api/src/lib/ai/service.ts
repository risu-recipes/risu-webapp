import type { AiModel } from "@risu/shared/ai";
import type { z } from "zod";
import type { AppContext } from "../../context";
import type { AiConnection, AiQuestion } from "./providers/provider";
import type { AiTransportDeps } from "./transport";
import { AiError } from "./aiError";
import { jsonSchemaOf, parseAnswer } from "./answerSchema";
import { adapters } from "./providers/adapters";
import { createAiTransport } from "./transport";

/** Talks to the provider; who may ask and how often is in access.ts */
export function createAiService(ctx: Pick<AppContext, "log">, deps: AiTransportDeps = {}) {
  const send = createAiTransport(ctx, deps);

  /** An answer in another shape than documented is no answer */
  function read<T>(reader: () => T): T {
    try {
      return reader();
    } catch (error) {
      throw error instanceof AiError ? error : new AiError("ai_failed");
    }
  }

  return {
    async listModels(connection: AiConnection): Promise<AiModel[]> {
      const adapter = adapters[connection.provider];
      const answer = await send(connection, adapter, adapter.models(connection));
      return read(() => adapter.readModels(answer));
    },

    async ask<T extends z.ZodType>(connection: AiConnection, model: string, question: Pick<AiQuestion, "system" | "messages">, answerSchema: T, signal?: AbortSignal): Promise<z.output<T>> {
      const adapter = adapters[connection.provider];
      const schema = jsonSchemaOf(answerSchema);
      const sendQuestion = (promptOnly: boolean) => send(connection, adapter, adapter.ask(connection, model, { ...question, schema, promptOnly }), signal);
      const answer = await sendQuestion(false).catch((error) => {
        // Some servers refuse the format, but follow the schema in the text
        if (connection.provider === "custom" && error instanceof AiError && error.aiCode === "ai_model_refused") {
          return sendQuestion(true);
        }
        throw error;
      });
      return parseAnswer(answerSchema, read(() => adapter.readAnswer(answer)));
    },
  };
}

export type AiService = ReturnType<typeof createAiService>;
