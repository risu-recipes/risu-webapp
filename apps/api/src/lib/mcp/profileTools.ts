import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpCaller } from "./defineTool";
import { dietaryNeedsSchema } from "@risu/shared/foods/dietaryNeeds";
import { notificationListQuerySchema, notificationPreferencesPatchSchema } from "@risu/shared/notification";
import { dailyNeeds } from "@risu/shared/nutrition/dailyNeeds";
import { nutritionProfileSchema } from "@risu/shared/nutrition/profile";
import { preferencesSchema, profileSchema, shownName } from "@risu/shared/user";
import { z } from "zod";
import { toPublicUser } from "../auth/account/publicUser";
import { getDietaryNeeds } from "../foods/dietaryNeeds";
import { setDietaryNeeds } from "../me/dietaryNeeds";
import { getNutritionProfile, removeNutritionProfile, setNutritionProfile } from "../me/nutritionProfile";
import { updatePreferences, updateProfile } from "../me/profile";
import { deleteNotification, listNotifications, markAllRead, markRead, unreadCount } from "../notifications/notifications";
import { getPreferences as getNotificationPreferences, updatePreferences as updateNotificationPreferences } from "../notifications/preferences";
import { defineTool, idInput, toolResult } from "./defineTool";

// safeExtend keeps the shared "send at least one field" rule
const preferencesInput = preferencesSchema.safeExtend({
  units: preferencesSchema.shape.units.describe("How amounts are shown: original (as written), metric or imperial"),
  theme: preferencesSchema.shape.theme.describe("Color theme of the web app"),
  showNutrition: preferencesSchema.shape.showNutrition.describe("Whether recipe pages show you the nutrition estimate"),
  planView: preferencesSchema.shape.planView.describe("How the web app shows the meal plan"),
  locale: preferencesSchema.shape.locale.describe("Language of the web app; null follows the browser"),
  timezone: preferencesSchema.shape.timezone.describe("IANA time zone such as Europe/Berlin: decides what today is in your meal plan, also in your household's while you manage it; null uses the server's"),
});

const profileInput = profileSchema.safeExtend({
  displayName: profileSchema.shape.displayName.describe("The name others see; an empty text falls back to the account name"),
  bio: profileSchema.shape.bio.describe("A short text about you on your public profile; an empty text clears it"),
  username: profileSchema.shape.username.describe("Your unique username (3 to 30 lowercase letters, digits, _ or -); links to the old one stop working"),
});

// safeExtend keeps the shared rule that the body fields are needed without an own number
const nutritionProfileInput = nutritionProfileSchema.safeExtend({
  formula: nutritionProfileSchema.shape.formula.describe("Which Mifflin-St Jeor formula: female, male, or average (the middle of the two)"),
  birthYear: nutritionProfileSchema.shape.birthYear.describe("Year of birth; adults only (18 to 110 this year)"),
  heightCm: nutritionProfileSchema.shape.heightCm.describe("Height in whole centimetres (100 to 250)"),
  weightKg: nutritionProfileSchema.shape.weightKg.describe("Weight in kg (30 to 300); with ownKcal it still sets the protein target"),
  activity: nutritionProfileSchema.shape.activity.describe("sitting (× 1.2), light (× 1.375), active (× 1.55) or very (× 1.725)"),
  goalPercent: nutritionProfileSchema.shape.goalPercent.describe("-20 to 20 in steps of 10: negative to lose, positive to gain, 0 to keep the weight"),
  ownKcal: nutritionProfileSchema.shape.ownKcal.describe("Your own number of kcal a day (800 to 6000), for example from a doctor; replaces the calculation and counts as it is (no goal), the other fields may then be null"),
});

const dietaryNeedsInput = dietaryNeedsSchema.extend({
  diet: dietaryNeedsSchema.shape.diet.describe("vegan (nothing from animals), vegetarian (no meat or fish), pescetarian (fish, but no meat), or null for no special diet"),
  avoids: dietaryNeedsSchema.shape.avoids.describe("Allergies, and what you never eat"),
});

const listInput = z.object({
  unread: z.boolean().default(false).describe("Only unread notifications"),
  page: notificationListQuerySchema.shape.page.describe("Page number, starting at 1"),
  pageSize: notificationListQuerySchema.shape.pageSize.describe("Notifications per page (1 to 100)"),
});

const notificationId = z.object({ id: idInput("The id of a notification, as returned by list_notifications") });

const notificationPreferencesInput = notificationPreferencesPatchSchema.extend({
  kinds: notificationPreferencesPatchSchema.shape.kinds.describe(
    "Per notification kind, the channels to switch on (true) or off (false), e.g. { \"household_invite\": { \"email\": true } }; kinds and channels left out stay as they are"
  ),
});

export function registerProfileTools(server: McpServer, caller: McpCaller): void {
  registerAccountTools(server, caller);
  registerNotificationTools(server, caller);
  registerNotificationPreferenceTools(server, caller);
  registerNutritionProfileTools(server, caller);
  registerDietaryNeedsTools(server, caller);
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
    { title: "Update your preferences", description: "Changes your units, theme, whether nutrition is shown, meal plan view, language or time zone; send only what changes.", scope: "profile:write", input: preferencesInput, readOnly: false },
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

function registerDietaryNeedsTools(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "get_dietary_needs",
    {
      title: "Get your diet and allergies",
      description: "Returns your diet (null for no special one) and what recipes must not contain for you. get_household has those of the other members.",
      scope: "profile:read",
      input: z.object({}),
      readOnly: true,
    },
    () => toolResult("Your diet and allergies", { dietaryNeeds: getDietaryNeeds(ctx.db, user.id) })
  );

  defineTool(
    server,
    caller,
    "set_dietary_needs",
    {
      title: "Set your diet and allergies",
      description:
        "Replaces your diet and allergies: send both fields, since one left out goes back to nothing. The meal plan's rules skip recipes that contain what you can't eat, and everyone in your household can see them.",
      scope: "profile:write",
      input: dietaryNeedsInput,
      readOnly: false,
      destructive: true,
    },
    (input) => toolResult("Saved your diet and allergies", { dietaryNeeds: setDietaryNeeds(ctx, user.id, input) })
  );
}

/** The day worked out from a profile, so a model does not repeat the formula */
const withNeeds = (profile: ReturnType<typeof getNutritionProfile>) => ({ profile, dailyNeeds: profile && dailyNeeds(profile, new Date().getFullYear()) });

function registerNutritionProfileTools(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "get_nutrition_profile",
    {
      title: "Get your daily needs",
      description:
        "Returns the daily needs you set for nutrition (formula, year of birth, height, weight, activity, goal as a percentage of the day, or your own kcal) and the day worked out from them; null when not set. Estimates for adults, not medical advice.",
      scope: "profile:read",
      input: z.object({}),
      readOnly: true,
    },
    () => {
      const profile = getNutritionProfile(ctx, user.id);
      return toolResult(profile ? "Your daily needs" : "No daily needs set", withNeeds(profile));
    }
  );

  defineTool(
    server,
    caller,
    "set_nutrition_profile",
    {
      title: "Set your daily needs",
      description: "Replaces your daily needs. Send formula, birthYear, heightCm, weightKg, activity and goalPercent, or ownKcal (the others may then be null). Only you can see them.",
      scope: "profile:write",
      input: nutritionProfileInput,
      readOnly: false,
      destructive: true,
    },
    (input) => {
      const profile = setNutritionProfile(ctx, user.id, input);
      return toolResult(`Saved your daily needs: about ${withNeeds(profile).dailyNeeds?.kcal} kcal a day`, withNeeds(profile));
    }
  );

  defineTool(
    server,
    caller,
    "remove_nutrition_profile",
    { title: "Remove your daily needs", description: "Deletes the daily needs you set; recipes then compare with the EU 2,000 kcal day.", scope: "profile:write", input: z.object({}), readOnly: false, destructive: true },
    () => {
      removeNutritionProfile(ctx, user.id);
      return toolResult("Removed your daily needs", {});
    }
  );
}
