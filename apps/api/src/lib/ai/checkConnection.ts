import type { AppContext } from "../../context";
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
    if (!(error instanceof AiError) || !["ai_model_refused", "ai_failed", "ai_busy"].includes(error.aiCode)) {
      throw error;
    }
  }
  await ask([question]);
  return { readsImages: false };
}
