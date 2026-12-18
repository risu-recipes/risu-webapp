import type { Db } from "../../db/connection";
import { eq } from "drizzle-orm";
import { instanceSettings } from "../../db/schema";

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Runs `seed` the first time only: the mark stays in the instance settings, so defaults an admin
 * deleted do not come back at the next start. `isEmpty` guards instances that already hold their own data.
 * Runs at startup, before the server takes requests. Mark and seed are one transaction, so a seed that
 * fails leaves no mark behind and runs again at the next start.
 */
export function seedOnce(db: Db, mark: string, isEmpty: (tx: Tx) => boolean, seed: (tx: Tx) => void): void {
  db.transaction((tx) => {
    if (tx.select().from(instanceSettings).where(eq(instanceSettings.key, mark)).get()) {
      return;
    }
    tx.insert(instanceSettings).values({ key: mark, value: "true" }).run();
    if (isEmpty(tx)) {
      seed(tx);
    }
  });
}
