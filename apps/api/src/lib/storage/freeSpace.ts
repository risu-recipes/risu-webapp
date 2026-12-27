import fs from "node:fs";
import { CodedHttpException } from "../http/errors";

/** Kept free for the database: when nothing can be written, not even an admin can sign in to clear up */
const reserveBytes = 200 * 1024 * 1024;
const reserveShare = 0.05;

export interface VolumeSpace {
  free: number;
  size: number;
}

/** The folder has to exist */
export function spaceOf(dir: string): VolumeSpace {
  const volume = fs.statfsSync(dir);
  // bavail, not bfree: what root alone may still use does not help the app
  return { free: volume.bavail * volume.bsize, size: volume.blocks * volume.bsize };
}

/** Some network and FUSE mounts report no size: then let it go on */
export function hasRoomFor(bytes: number, space: VolumeSpace, reserve = Math.min(reserveBytes, space.size * reserveShare)): boolean {
  return space.size === 0 || space.free - bytes >= reserve;
}

/** Throws 507 `storage_full` when `bytes` more do not fit on the volume */
export function assertRoomFor(bytes: number, dir: string): void {
  if (!hasRoomFor(bytes, spaceOf(dir))) {
    throw new CodedHttpException(507, "storage_full", "There is not enough free space left on the server");
  }
}
