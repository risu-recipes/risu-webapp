import type { AppContext } from "../context";
import type { PeerEnv } from "../lib/communities/peerRequests";
import { Hono } from "hono";
import { getMembers, getPeerCover, getPeerCoverThumb, getPeerInfo, getPeerOverview, getPeerRecipe, getPeerStepPicture, postChanged, postInviteInfo, postMembers, postPeerEntries, postPeerJoin, postPeerLeave, postPeerReport } from "../controllers/peerController";
import { requireMember, requireSignature } from "../lib/communities/peerRequests";
import { jsonBodyLimit, maxJsonBodyBytes } from "../lib/http/jsonBodyLimit";
import { limitRequests } from "../lib/http/rateLimit";
import { rateLimits } from "../lib/http/rateLimits";

/** What the servers of a community ask each other (docs/communities.md). No session and no API key counts here, only signatures */
export function peerRoutes(ctx: AppContext) {
  const open = limitRequests(ctx, "peer-open", rateLimits.peerOpen);
  const signed = requireSignature(ctx);
  const member = requireMember(ctx);
  return new Hono<PeerEnv>()
    // Whatever type it says it has: the general limit for JSON bodies goes by that
    .use(jsonBodyLimit(maxJsonBodyBytes))
    .get("/", open, getPeerInfo(ctx))
    .post("/invite", open, postInviteInfo(ctx))
    .post("/join", open, signed, postPeerJoin(ctx))
    .get("/members", signed, getMembers(ctx))
    .post("/members", signed, postMembers(ctx))
    .post("/leave", signed, member, postPeerLeave(ctx))
    .post("/changed", signed, member, postChanged(ctx))
    .post("/reports", signed, member, postPeerReport(ctx))
    .get("/recipes", signed, member, getPeerOverview(ctx))
    .post("/recipes/entries", signed, member, postPeerEntries(ctx))
    .get("/recipes/:id", signed, member, getPeerRecipe(ctx))
    .get("/recipes/:id/images/cover", signed, member, getPeerCover(ctx))
    .get("/recipes/:id/images/cover-thumb", signed, member, getPeerCoverThumb(ctx))
    .get("/recipes/:id/images/steps/:stepId", signed, member, getPeerStepPicture(ctx));
}
