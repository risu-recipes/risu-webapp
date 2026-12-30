import type { ErrorCode } from "@risu/shared/errors";
import { CodedHttpException } from "../http/errors";

const errors = {
  ai_unavailable: { status: 409, message: "AI is not available for you on this server" },
  ai_limit_reached: { status: 409, message: "Your AI requests for this month are used up" },
  ai_key_refused: { status: 422, message: "The AI provider refuses the API key" },
  ai_out_of_credit: { status: 422, message: "The account at the AI provider has no credit left or reached its spending limit" },
  ai_busy: { status: 422, message: "The AI provider is overloaded right now" },
  ai_rate_limited: { status: 422, message: "The API key reached a limit of the AI provider" },
  ai_provider_error: { status: 422, message: "The AI provider has a problem" },
  ai_unreachable: { status: 422, message: "The AI provider could not be reached or took too long" },
  ai_model_refused: { status: 422, message: "The AI model does not exist or does not take this request" },
  ai_failed: { status: 422, message: "The AI gave no usable answer" },
} as const satisfies Partial<Record<ErrorCode, unknown>>;

export type AiErrorCode = keyof typeof errors;

/** Not 401 or 403, which the web app takes for an ended session */
export class AiError extends CodedHttpException {
  constructor(readonly aiCode: AiErrorCode) {
    super(errors[aiCode].status, aiCode, errors[aiCode].message);
  }
}
