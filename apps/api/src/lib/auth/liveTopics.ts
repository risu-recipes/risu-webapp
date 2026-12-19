import type { Db } from "../../db/connection";
import type { LiveListener, LiveViewer } from "../live/live";
import { householdTopic, instanceTopic, userTopic } from "@risu/shared/live";
import { eq } from "drizzle-orm";
import { householdMembers } from "../../db/schema";
import { keyMaySee, topicsForKey } from "../live/keyScopes";
import { assertActiveUser } from "./permissions";

/**
 * Live topics for a viewer: the user's own, their household's, and the instance-wide one. Visitors get 401. An API
 * key only hears about resources its scopes can read (lib/live/keyScopes.ts); sessions hear everything. The
 * viewer comes from loadSession, so the route's access check (lib/apiKeys/access.ts) already ran.
 */
export function resolveUserTopics(db: Db) {
  return ({ user: viewer, session, apiKey }: LiveViewer): LiveListener => {
    const user = assertActiveUser(viewer);
    const topics = [userTopic(user.id)];
    const membership = db.select({ householdId: householdMembers.householdId }).from(householdMembers).where(eq(householdMembers.userId, user.id)).get();
    if (membership) {
      topics.push(householdTopic(membership.householdId));
    }
    topics.push(instanceTopic);
    if (!apiKey) {
      return { topics, owner: { userId: user.id, sessionId: session?.id } };
    }
    const { scopes } = apiKey;
    return { topics: topicsForKey(scopes, topics), accepts: (event) => keyMaySee(scopes, event), owner: { userId: user.id, keyId: apiKey.id } };
  };
}
