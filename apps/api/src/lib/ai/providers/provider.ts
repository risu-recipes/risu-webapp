import type { AiModel, AiProvider } from "@risu/shared/ai";
import type { AiErrorCode } from "../aiError";

export type AiPart =
  | { type: "text"; text: string } |
  /** `data` is base64 */
  { type: "image"; mimeType: string; data: string } |
  { type: "pdf"; name: string; data: string };

export interface AiMessage {
  role: "user" | "assistant";
  parts: AiPart[];
}

export interface AiQuestion {
  system: string;
  messages: AiMessage[];
  /** JSON schema the answer follows, within what all providers support (see answerSchema.ts) */
  schema: Record<string, unknown>;
  /** Without the provider's own support for schemas, where `mayRefuseSchema` */
  promptOnly?: boolean;
}

export interface AiConnection {
  provider: AiProvider;
  apiKey: string | null;
  /** Without a slash at the end; only for `custom` */
  address: string | null;
}

export interface ProviderRequest {
  url: string;
  headers: Record<string, string>;
  /** Without one it is a GET */
  body?: unknown;
}

/** Only shapes requests and reads answers; sending is in transport.ts */
export interface ProviderAdapter {
  readsPdf: boolean;
  /** Then it is asked again with the schema only in the text */
  mayRefuseSchema?: boolean;
  models: (connection: AiConnection) => ProviderRequest;
  readModels: (answer: unknown) => AiModel[];
  ask: (connection: AiConnection, model: string, question: AiQuestion) => ProviderRequest;
  /** The text of the answer; throws AiError when it was refused or cut off */
  readAnswer: (answer: unknown) => string;
  /** What a refusal means where the status alone does not say it */
  refusalOf?: (status: number, answer: unknown) => AiErrorCode | undefined;
}
