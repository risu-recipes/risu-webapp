import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpCaller } from "./defineTool";
import { notificationListQuerySchema, notificationPreferencesPatchSchema } from "@risu/shared/notification";
import { preferencesSchema, profileSchema, shownName } from "@risu/shared/user";
import { z } from "zod";
import { toPublicUser } from "../auth/publicUser";
import { updatePreferences, updateProfile } from "../me/profile";
import { deleteNotification, listNotifications, markAllRead, markRead, unreadCount } from "../notifications/notifications";
import { getPreferences as getNotificationPreferences, updatePreferences as updateNotificationPreferences } from "../notifications/preferences";
import { defineTool, toolResult } from "./defineTool";

// safeExtend keeps the shared "send at least one field" rule
const preferencesInput = preferencesSchema.safeExtend({
  units: preferencesSchema.shape.units.describe("How amounts are shown: original (as written), metric or imperial"),
  theme: preferencesSchema.shape.theme.describe("Color theme of the web app"),
  showNutrition: preferencesSchema.shape.showNutrition.describe("Whether recipe pages show you the nutrition estimate"),
  locale: preferencesSchema.shape.locale.describe("Language of the web app; null follows the browser"),
  timezone: preferencesSchema.shape.timezone.describe("IANA time zone such as Europe/Berlin; null follows the browser"),
});

const profileInput = profileSchema.safeExtend({
  displayName: profileSchema.shape.displayName.describe("The name others see; an empty text falls back to the account name"),
  bio: profileSchema.shape.bio.describe("A short text about you on your public profile; an empty text clears it"),
  username: profileSchema.shape.username.describe("Your unique username (3 to 30 lowercase letters, digits, _ or -); links to the old one stop working"),
});

const listInput = z.object({
  unread: z.boolean().default(false).describe("Only unread notifications"),
  page: notificationListQuerySchema.shape.page.describe("Page number, starting at 1"),
  pageSize: notificationListQuerySchema.shape.pageSize.describe("Notifications per page (1 to 100)"),
});

const notificationId = z.object({ id: z.string().min(1).max(64).describe("The id of a notification, as returned by list_notifications") });

const notificationPreferencesInput = notificationPreferencesPatchSchema.extend({
  kinds: notificationPreferencesPatchSchema.shape.kinds.describe(
    "Per notification kind, the channels to switch on (true) or off (false), e.g. { \"household_invite\": { \"email\": true } }; kinds and channels left out stay as they are"
  ),
});

/** Your profile, preferences and notifications */
export function registerProfileTools(server: McpServer, caller: McpCaller): void {
  registerAccountTools(server, caller);
  registerNotificationTools(server, caller);
  registerNotificationPreferenceTools(server, caller);
}

function registerAccountTools(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "get_my_account",
    {
      title: "Get your account",
      description: "Returns your account: id, email, name, username, display name, bio, role, and your preferences (units, theme, language, time zone).",
      scope: "profile:read",
      input: z.object({}),
      readOnly: true,
    },
    () => {
      const me = toPublicUser(user);
      return toolResult(`Account of ${shownName(me)}`, { user: me });
    }
  );

  defineTool(
    server,
    caller,
    "update_preferences",
    { title: "Update your preferences", description: "Changes your units, theme, whether nutrition is shown, language or time zone; send only what changes.", scope: "profile:write", input: preferencesInput, readOnly: false },
    (patch) => {
      const me = updatePreferences(ctx, user, patch);
      return toolResult("Updated your preferences", { user: me });
    }
  );

  defineTool(
    server,
    caller,
    "update_profile",
    { title: "Update your profile", description: "Changes your display name, username or bio; send only what changes.", scope: "profile:write", input: profileInput, readOnly: false },
    (patch) => {
      const me = updateProfile(ctx, user, patch);
      return toolResult("Updated your profile", { user: me });
    }
  );
}

function registerNotificationTools(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "list_notifications",
    {
      title: "List notifications",
      description:
        "Lists your notifications, newest first, with paging. Each has a kind and data (household_invite carries the inviteId for accept_household_invite). Also returns the unread count.",
      scope: "notifications:read",
      input: listInput,
      readOnly: true,
    },
    ({ unread, page, pageSize }) => {
      const list = listNotifications(ctx, user.id, notificationListQuerySchema.parse({ unread: String(unread), page, pageSize }));
      return toolResult(`${list.total} notifications, page ${list.page}, ${list.unread} unread`, { ...list });
    }
  );

  defineTool(
    server,
    caller,
    "get_unread_notification_count",
    { title: "Count unread notifications", description: "Returns how many of your notifications are unread.", scope: "notifications:read", input: z.object({}), readOnly: true },
    () => {
      const unread = unreadCount(ctx.db, user.id);
      return toolResult(`${unread} unread notifications`, { unread });
    }
  );

  defineTool(
    server,
    caller,
    "mark_notification_read",
    { title: "Mark a notification as read", description: "Marks one of your notifications as read and returns the new unread count.", scope: "notifications:write", input: notificationId, readOnly: false },
    ({ id }) => {
      const unread = markRead(ctx, user.id, id);
      return toolResult(`Marked as read, ${unread} unread left`, { unread });
    }
  );

  defineTool(
    server,
    caller,
    "mark_all_notifications_read",
    { title: "Mark all notifications as read", description: "Marks all your notifications as read.", scope: "notifications:write", input: z.object({}), readOnly: false },
    () => {
      const unread = markAllRead(ctx, user.id);
      return toolResult("Marked all notifications as read", { unread });
    }
  );

  defineTool(
    server,
    caller,
    "delete_notification",
    {
      title: "Delete a notification",
      description: "Deletes one of your notifications and returns the new unread count.",
      scope: "notifications:write",
      input: notificationId,
      readOnly: false,
      destructive: true,
    },
    ({ id }) => {
      const unread = deleteNotification(ctx, user.id, id);
      return toolResult(`Deleted the notification, ${unread} unread left`, { unread });
    }
  );
}

function registerNotificationPreferenceTools(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "get_notification_preferences",
    {
      title: "Get notification preferences",
      description: "Returns, for each notification kind that applies to you, whether it shows in the app and is emailed, and whether email is set up on this server at all.",
      scope: "notifications:read",
      input: z.object({}),
      readOnly: true,
    },
    () => toolResult("Notification preferences", { ...getNotificationPreferences(ctx, user) })
  );

  defineTool(
    server,
    caller,
    "update_notification_preferences",
    {
      title: "Update notification preferences",
      description: "Switches in-app or email notifications on or off per kind. Kinds that do not apply to you are ignored.",
      scope: "notifications:write",
      input: notificationPreferencesInput,
      readOnly: false,
    },
    (patch) => toolResult("Updated notification preferences", { ...updateNotificationPreferences(ctx, user, patch) })
  );
}
