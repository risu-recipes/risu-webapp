import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpCaller } from "./defineTool";
import { acceptHouseholdInviteSchema, createHouseholdInviteSchema, createHouseholdSchema, handOverSchema, householdInviteeSearchSchema, updateHouseholdSchema } from "@risu/shared/household";
import { z } from "zod";
import { acceptInviteById, createHouseholdInvite, declineInvite, listHouseholdInvites, listReceivedInvites, revokeHouseholdInvite, searchInvitees } from "../households/householdInvites";
import { createHousehold, getHousehold, handOverManager, leaveHousehold, removeMember, updateHousehold } from "../households/households";
import { defineTool, toolResult } from "./defineTool";

const memberId = z.string().min(1).max(64).describe("The userId of a member, as listed by get_household");
const sentInviteId = z.string().min(1).max(64).describe("The id of an invite, as listed by list_household_invites");
const receivedInviteId = z.string().min(1).max(64).describe("The id of an invite you received, as listed by list_received_household_invites");

const createInput = createHouseholdSchema.extend({
  name: createHouseholdSchema.shape.name.describe("Name of the household, e.g. \"Home\""),
  timezone: createHouseholdSchema.shape.timezone.describe("IANA time zone such as Europe/Berlin, used for the meal plan; the server's if left out"),
});

// safeExtend keeps the shared refinements ("at least one field", "one target, not several")
const updateInput = updateHouseholdSchema.safeExtend({
  name: updateHouseholdSchema.shape.name.describe("The new name"),
  timezone: updateHouseholdSchema.shape.timezone.describe("The new IANA time zone, such as Europe/Berlin"),
});

const inviteInput = createHouseholdInviteSchema.safeExtend({
  userId: createHouseholdInviteSchema.shape.userId.describe("Invite this user by id; only they can accept"),
  username: createHouseholdInviteSchema.shape.username.describe("Invite the user with exactly this username (any case, without the @); only they can accept"),
  email: createHouseholdInviteSchema.shape.email.describe("Invite the account with this email; only they can accept. Needs email to be set up on the server"),
  expiresInDays: createHouseholdInviteSchema.shape.expiresInDays.describe("Days until the invite expires (default 7)"),
});

const inviteeInput = householdInviteeSearchSchema.extend({
  query: householdInviteeSearchSchema.shape.query.describe("At least 2 characters: the start of a username (without the @) or part of a name, any case"),
});

const handOverInput = handOverSchema.extend({ userId: memberId });

const acceptInput = acceptHouseholdInviteSchema.extend({
  id: receivedInviteId,
  confirm: acceptHouseholdInviteSchema.shape.confirm.describe("Must be true: send it only after the user agreed to join and share their shopping list and meal plan"),
});

/** Your household: members, invites and the household manager */
export function registerHouseholdTools(server: McpServer, caller: McpCaller): void {
  registerHouseholdReads(server, caller);
  registerHouseholdChanges(server, caller);
  registerInviteTools(server, caller);
}

function registerHouseholdReads(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "get_household",
    {
      title: "Get your household",
      description: "Returns your household with its members (userId, name, role), your own role and its time zone, or null when you are not in one.",
      scope: "household:read",
      input: z.object({}),
      readOnly: true,
    },
    () => {
      const household = getHousehold(ctx, user.id);
      return toolResult(household ? `Household "${household.name}" with ${household.members.length} members` : "You are not in a household", { household });
    }
  );

  defineTool(
    server,
    caller,
    "search_household_invitees",
    {
      title: "Search people to invite",
      description:
        "Finds up to 8 people by the start of their username or part of their name, best matches first, with whether each can be invited (invitable), is already in your household (member) or has an open invite (invited). Invite one with invite_to_household and their username. Only the household manager can.",
      scope: "household:read",
      input: inviteeInput,
      readOnly: true,
    },
    ({ query }) => {
      const items = searchInvitees(ctx, user.id, query);
      return toolResult(`${items.length} people found`, { items });
    }
  );

  defineTool(
    server,
    caller,
    "list_household_invites",
    { title: "List the household's invites", description: "Lists the open invites your household has sent. Only the household manager can.", scope: "household:read", input: z.object({}), readOnly: true },
    () => {
      const items = listHouseholdInvites(ctx, user.id);
      return toolResult(`${items.length} open invites`, { items });
    }
  );

  defineTool(
    server,
    caller,
    "list_received_household_invites",
    {
      title: "List household invites you received",
      description: "Lists the open invites other households sent to you, with the household's name, who invited you and how many members it has.",
      scope: "household:read",
      input: z.object({}),
      readOnly: true,
    },
    () => {
      const items = listReceivedInvites(ctx.db, user);
      return toolResult(`${items.length} invites`, { items });
    }
  );
}

function registerHouseholdChanges(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "create_household",
    {
      title: "Create a household",
      description: "Creates a household with you as its manager. You can only be in one household. Members share the shopping list and the meal plan.",
      scope: "household:write",
      input: createInput,
      readOnly: false,
    },
    (input) => {
      const household = createHousehold(ctx, user.id, input);
      return toolResult(`Created household "${household.name}"`, { household });
    }
  );

  defineTool(
    server,
    caller,
    "update_household",
    { title: "Update the household", description: "Renames the household or changes its time zone. Only the manager can.", scope: "household:write", input: updateInput, readOnly: false },
    (patch) => {
      const household = updateHousehold(ctx, user.id, patch);
      return toolResult(`Updated household "${household.name}"`, { household });
    }
  );

  defineTool(
    server,
    caller,
    "leave_household",
    {
      title: "Leave the household",
      description:
        "Takes you out of your household. A manager must hand the role over first unless they are the last member; the last member to leave deletes the household with its shopping list and meal plan.",
      scope: "household:write",
      input: z.object({}),
      readOnly: false,
      destructive: true,
    },
    () => {
      leaveHousehold(ctx, user.id);
      return toolResult("You left the household", { left: true });
    }
  );

  defineTool(
    server,
    caller,
    "remove_household_member",
    {
      title: "Remove a household member",
      description: "Removes a member from your household. Only the manager can.",
      scope: "household:write",
      input: z.object({ userId: memberId }),
      readOnly: false,
      destructive: true,
    },
    ({ userId }) => {
      const household = removeMember(ctx, user.id, userId);
      return toolResult("Removed the member", { household });
    }
  );

  defineTool(
    server,
    caller,
    "transfer_household_manager",
    {
      title: "Hand over the manager role",
      description: "Makes another member the household manager; you become a plain member and the invites you sent stop working. Only the manager can.",
      scope: "household:write",
      input: handOverInput,
      readOnly: false,
      destructive: true,
    },
    ({ userId }) => {
      const household = handOverManager(ctx, user.id, userId);
      return toolResult("Handed over the manager role", { household });
    }
  );
}

function registerInviteTools(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "invite_to_household",
    {
      title: "Invite someone to the household",
      description:
        "Invites one person to your household by userId, username or email; only they can accept, and they are notified. Invite links that anyone can use are made in the web app only. Only the manager can.",
      scope: "household:write",
      input: inviteInput,
      readOnly: false,
    },
    (input) => {
      const invite = createHouseholdInvite(ctx, user.id, input, { requireTarget: true });
      return toolResult(`Created invite ${invite.id}`, { invite });
    }
  );

  defineTool(
    server,
    caller,
    "revoke_household_invite",
    {
      title: "Revoke a household invite",
      description: "Withdraws an invite your household sent so it can no longer be accepted. Only the manager can.",
      scope: "household:write",
      input: z.object({ id: sentInviteId }),
      readOnly: false,
      destructive: true,
    },
    ({ id }) => {
      revokeHouseholdInvite(ctx, user.id, id);
      return toolResult("Revoked the invite", { revoked: id });
    }
  );

  defineTool(
    server,
    caller,
    "accept_household_invite",
    {
      title: "Accept a household invite",
      description: "Joins the household of an invite you received. Ask the user first: members share the shopping list and the meal plan. You cannot join while you are in a household.",
      scope: "household:write",
      input: acceptInput,
      readOnly: false,
    },
    ({ id }) => {
      const household = acceptInviteById(ctx, user, id);
      return toolResult(`Joined household "${household.name}"`, { household });
    }
  );

  defineTool(
    server,
    caller,
    "decline_household_invite",
    { title: "Decline a household invite", description: "Declines an invite you received.", scope: "household:write", input: z.object({ id: receivedInviteId }), readOnly: false },
    ({ id }) => {
      declineInvite(ctx, user, id);
      return toolResult("Declined the invite", { declined: id });
    }
  );
}
