import type { DbCtx } from "../../context";
import type { PeerKeys } from "./peerKeys";
import { readStored, writeStored } from "../instance/storedValue";
import { newPeerKeys } from "./peerKeys";

/** Made on first use and kept for good: a new pair would be a stranger to others */
export function ownPeerKeys(ctx: DbCtx): PeerKeys {
  const stored = readStored(ctx, "peerKeys") as PeerKeys | null | undefined;
  if (stored) {
    return stored;
  }
  const keys = newPeerKeys();
  writeStored(ctx, "peerKeys", keys);
  return keys;
}
