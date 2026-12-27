import type { LiveEvent } from "@risu/shared/live";
import type { AppEnv } from "../auth/types";
import type { Logger } from "../logging/logger";
import type { Hub, HubLimits, LiveOwner } from "./hub";
import { publicTopic } from "@risu/shared/live";
import { createHub } from "./hub";

export const defaultHeartbeatMs = 25_000;
export const reconnectHintMs = 3000;

/** `accepts` filters events by API key scopes */
export interface LiveListener {
  topics: string[];
  accepts?: (event: LiveEvent) => boolean;
  /** Lets the hub end the connection when the owner's access changes, as in `hub.closeUser` */
  owner?: LiveOwner;
  /** Session or key expiry; the connection ends then */
  endsAt?: Date | null;
}

/** As loadSession (lib/auth/sessionMiddleware.ts) found them */
export type LiveViewer = Pick<AppEnv["Variables"], "user" | "session" | "apiKey">;

export interface Live {
  hub: Hub;
  /** The app wires in resolveUserTopics (401 visitors, 403 without topics); the default is for tests */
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
