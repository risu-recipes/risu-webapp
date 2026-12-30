import type { AppContext } from "../../context";
import type { AiErrorCode } from "./aiError";
import type { AiConnection, AiPart } from "./providers/provider";
import { Buffer } from "node:buffer";
import sharp from "sharp";
import { z } from "zod";
import { AiError } from "./aiError";

const colors = ["red", "green", "blue", "yellow", "none"] as const;
const answerSchema = z.object({ color: z.enum(colors) });
const system = "You help to test a connection. Answer the question.";
const question: AiPart = { type: "text", text: "Which color is the picture? Answer none if you see no picture." };

const bluePicture = () => sharp({ create: { width: 64, height: 64, channels: 3, background: "#0000ff" } }).jpeg().toBuffer();

/** An own server may fail with a 500 at a picture; at a known provider that says nothing about its model */
const isAboutPicture = (code: AiErrorCode, { provider }: AiConnection) => code === "ai_model_refused" || code === "ai_failed" || ((code === "ai_busy" || code === "ai_provider_error") && provider === "custom");

/**
 * Asks a small question with a picture, as a list of models does not say which of them see. Throws when the model
 * does not answer without one either
 */
export async function checkConnection({ ai }: Pick<AppContext, "ai">, connection: AiConnection, model: string): Promise<{ readsImages: boolean }> {
  const ask = (parts: AiPart[]) => ai.ask(connection, model, { system, messages: [{ role: "user", parts }] }, answerSchema);
  try {
    const { color } = await ask([{ type: "image", mimeType: "image/jpeg", data: Buffer.from(await bluePicture()).toString("base64") }, question]);
    return { readsImages: color === "blue" };
  } catch (error) {
    // Everything else says something about the connection, not about pictures
    if (!(error instanceof AiError) || !isAboutPicture(error.aiCode, connection)) {
      throw error;
    }
  }
  await ask([question]);
  return { readsImages: false };
}
