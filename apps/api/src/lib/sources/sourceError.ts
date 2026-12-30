import type { SourceProblem } from "@risu/shared/source";
import { CodedHttpException } from "../http/errors";

/** Also an HTTP error, so routes need no translation */
export class SourceError extends CodedHttpException {
  constructor(readonly problem: SourceProblem) {
    super(problem === "source_key_refused" ? 409 : 502, problem, messages[problem]);
  }
}

const messages: Record<SourceProblem, string> = {
  source_unreachable: "The source does not answer",
  source_unreadable: "The source does not offer recipes in a format this server can read",
  source_key_refused: "The source does not accept the API key",
};
