import type { Db, Tx } from "../../db/connection";
import { eq } from "drizzle-orm";
import { instanceSettings } from "../../db/schema";

/**
 * The mark keeps defaults an admin deleted from coming back; `isEmpty` guards instances with their own data.
 * Mark and seed are one transaction, so a failed seed runs again at the next start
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
