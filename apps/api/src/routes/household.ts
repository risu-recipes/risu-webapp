import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { deleteInvite, deleteMember, getInvitees, getInvites, getLookup, getMine, getReceived, patchHousehold, postAccept, postAcceptByToken, postDecline, postHousehold, postInvite, postLeave, postManager } from "../controllers/householdController";
import { requireUser } from "../lib/auth/permissions";

export function householdRoutes(ctx: AppContext) {
  return new Hono<AppEnv>()
    .use(requireUser)
    .get("/", getMine(ctx))
    .post("/", postHousehold(ctx))
    .patch("/", patchHousehold(ctx))
    .post("/leave", postLeave(ctx))
    .delete("/members/:userId", deleteMember(ctx))
    .post("/manager", postManager(ctx))
    .get("/invitees", getInvitees(ctx))
    .get("/invites", getInvites(ctx))
    .post("/invites", postInvite(ctx))
    .get("/invites/received", getReceived(ctx))
    .get("/invites/lookup", getLookup(ctx))
    .post("/invites/accept", postAcceptByToken(ctx))
    .delete("/invites/:id", deleteInvite(ctx))
    .post("/invites/:id/accept", postAccept(ctx))
    .post("/invites/:id/decline", postDecline(ctx));
}
