import type { DbCtx } from "../../context";
import type { PeerKeys } from "./peerKeys";
import { readStored, writeStored } from "../instance/storedValue";
import { newPeerKeys } from "./peerKeys";

/** The key pair other servers know this one by. Made the first time it is needed and kept for good: with another one it would be a stranger to them */
export function ownPeerKeys(ctx: DbCtx): PeerKeys {
  const stored = readStored(ctx, "peerKeys") as PeerKeys | null | undefined;
  if (stored) {
    return stored;
  }
  const keys = newPeerKeys();
  writeStored(ctx, "peerKeys", keys);
  return keys;
}
