import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getNotificationPreferences, getNotifications, getUnreadCount, patchNotificationPreferences, postRead, postReadAll, removeNotification } from "../controllers/notificationsController";
import { requireUser } from "../lib/auth/permissions";

export function notificationRoutes(ctx: AppContext) {
  return new Hono<AppEnv>()
    .use(requireUser)
    .get("/", getNotifications(ctx))
    .get("/unread-count", getUnreadCount(ctx))
    .get("/preferences", getNotificationPreferences(ctx))
    .patch("/preferences", patchNotificationPreferences(ctx))
    .post("/read-all", postReadAll(ctx))
    .post("/:id/read", postRead(ctx))
    .delete("/:id", removeNotification(ctx));
}
