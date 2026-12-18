import type { Db } from "../../db/connection";
import type { LiveListener } from "../live/live";
import type { Auth } from "./createAuth";
import { householdTopic, instanceTopic, userTopic } from "@risu/shared/live";
import { eq } from "drizzle-orm";
import { householdMembers } from "../../db/schema";
import { authenticateKey, bearerKeyOf } from "../apiKeys/apiKeys";
import { keyMaySee, topicsForKey } from "../live/keyScopes";
import { assertActiveUser } from "./permissions";
import { sessionOfHeaders } from "./sessionMiddleware";

/**
 * Live topics for a request: the user's own, their household's, and the instance-wide one. Visitors get 401. An API
 * key only hears about resources its scopes can read (lib/live/keyScopes.ts); sessions hear everything.
 */
export function resolveUserTopics(auth: Auth, db: Db) {
  return async (request: Request): Promise<LiveListener> => {
    const secret = bearerKeyOf(request.headers);
    // The route's access check (lib/apiKeys/access.ts) already ran; this only finds the user
    const found = secret ? authenticateKey(db, secret) : null;
    const session = secret ? null : await sessionOfHeaders(auth, request.headers);
    const user = assertActiveUser(found?.user ?? session?.user);
    const topics = [userTopic(user.id)];
    const membership = db.select({ householdId: householdMembers.householdId }).from(householdMembers).where(eq(householdMembers.userId, user.id)).get();
    if (membership) {
      topics.push(householdTopic(membership.householdId));
    }
    topics.push(instanceTopic);
    if (!found) {
      return { topics, owner: { userId: user.id, sessionId: session?.session.id } };
    }
    const { scopes } = found.key;
    return { topics: topicsForKey(scopes, topics), accepts: (event) => keyMaySee(scopes, event), owner: { userId: user.id, keyId: found.key.id } };
  };
}
