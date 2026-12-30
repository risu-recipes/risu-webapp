import type { AiAction } from "@risu/shared/aiActions";
import type { AppContext } from "../../../context";
import type { AuthUser } from "../../auth/types";
import { isDeepStrictEqual } from "node:util";
import { CodedHttpException } from "../../http/errors";
import { actionFacts } from "./actionFacts";
import { chatToolsFor } from "./chatTools";
import { toolInput } from "./toolInput";

/** Does what the person saw and agreed to, or nothing: the list or the plan may have changed since */
export async function runAction(ctx: AppContext, user: AuthUser, { input, facts }: AiAction): Promise<void> {
  const tools = chatToolsFor(ctx, user);
  const checked = toolInput(tools, facts.tool, input);
  if (!isDeepStrictEqual(actionFacts(ctx, user.id, facts.tool, checked), facts)) {
    throw new CodedHttpException(409, "ai_action_outdated", "Something changed since this was suggested; ask again");
  }
  await tools.get(facts.tool)!.run(checked);
}
