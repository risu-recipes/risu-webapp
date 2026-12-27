import type { Db } from "../../db/connection";
import type { LiveListener, LiveViewer } from "../live/live";
import { householdTopic, instanceTopic, userTopic } from "@risu/shared/live";
import { householdIdOf } from "../households/membership";
import { keyMaySee, topicsForKey } from "../live/keyScopes";
import { assertActiveUser } from "./permissions";

/** User, household and instance topics; visitors get 401. API keys only hear what their scopes can read */
export function resolveUserTopics(db: Db) {
  return ({ user: viewer, session, apiKey }: LiveViewer): LiveListener => {
    const user = assertActiveUser(viewer);
    const topics = [userTopic(user.id)];
    const household = householdIdOf(db, user.id);
    if (household) {
      topics.push(householdTopic(household));
    }
    topics.push(instanceTopic);
    if (!apiKey) {
      return { topics, owner: { userId: user.id, sessionId: session?.id }, endsAt: session?.expiresAt };
    }
    const { scopes } = apiKey;
    return { topics: topicsForKey(scopes, topics), accepts: (event) => keyMaySee(scopes, event), owner: { userId: user.id, keyId: apiKey.id }, endsAt: apiKey.expiresAt };
  };
}
