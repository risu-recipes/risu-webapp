import type { LiveEvent } from "@risu/shared/live";
import type { AppEnv } from "../auth/types";
import type { Logger } from "../logging/logger";
import type { Hub, HubLimits, LiveOwner } from "./hub";
import { publicTopic } from "@risu/shared/live";
import { createHub } from "./hub";

export const defaultHeartbeatMs = 25_000;
export const reconnectHintMs = 3000;

/** What a connection listens to; `accepts` drops events of those topics it may not see (an API key's scopes) */
export interface LiveListener {
  topics: string[];
  accepts?: (event: LiveEvent) => boolean;
  /** Lets the hub end the connection when the owner's access changes (hub.closeUser and friends) */
  owner?: LiveOwner;
}

/** Who opened the stream, as loadSession (lib/auth/sessionMiddleware.ts) already found them */
export type LiveViewer = Pick<AppEnv["Variables"], "user" | "session" | "apiKey">;

export interface Live {
  hub: Hub;
  /**
   * The topics a viewer may listen to. The app wires resolveUserTopics (lib/auth) in here: the
   * user's own and household topics, an HTTPException(401) for visitors. An empty list answers 403.
   * The default below is only for tests that do not care about users.
   */
  resolveTopics: (viewer: LiveViewer) => Promise<string[] | LiveListener> | string[] | LiveListener;
  heartbeatMs: number;
}

export function createLive(overrides: Partial<Live> = {}, log?: Logger, limits?: Partial<HubLimits>): Live {
  return {
    hub: createHub(log, limits),
    resolveTopics: () => [publicTopic],
    heartbeatMs: defaultHeartbeatMs,
    ...overrides,
  };
}
