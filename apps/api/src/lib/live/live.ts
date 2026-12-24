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
  /** When the session or key the connection was made with expires; the connection ends then */
  endsAt?: Date | null;
}

/** Who opened the stream, as loadSession (lib/auth/sessionMiddleware.ts) already found them */
export type LiveViewer = Pick<AppEnv["Variables"], "user" | "session" | "apiKey">;

export interface Live {
  hub: Hub;
  /**
   * The topics a viewer may listen to. The app wires resolveUserTopics (lib/auth) in here: the
   * user's own and household topics, a 401 for visitors. Without topics the answer is 403.
   * The default below is only for tests that do not care about users.
   */
  resolveTopics: (viewer: LiveViewer) => LiveListener;
  heartbeatMs: number;
}

export function createLive(overrides: Partial<Live> = {}, log?: Logger, limits?: Partial<HubLimits>): Live {
  return {
    hub: createHub(log, limits),
    resolveTopics: () => ({ topics: [publicTopic] }),
    heartbeatMs: defaultHeartbeatMs,
    ...overrides,
  };
}
