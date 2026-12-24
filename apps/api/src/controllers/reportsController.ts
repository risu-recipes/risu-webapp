import type { Context } from "hono";
import type { AppContext } from "../context";
import { createReportSchema, reportActionSchema, reportListQuerySchema } from "@risu/shared/report";
import { currentUser } from "../lib/auth/permissions";
import { parseJsonBody } from "../lib/http/parseBody";
import { pathParam } from "../lib/http/pathParam";
import { dismissReport, getReport, listReports, makeReportedPrivate, resolveReport, suspendReportedOwner } from "../lib/reports/adminReports";
import { createReport } from "../lib/reports/reports";

// The action body is optional: a bare POST is fine
const actionBody = async (c: Context) => reportActionSchema.parse((await parseJsonBody(c)) ?? {});

export function postReport(ctx: AppContext) {
  return async (c: Context) => c.json(createReport(ctx, currentUser(c), createReportSchema.parse(await parseJsonBody(c))), 201);
}

export function getAdminReports(ctx: AppContext) {
  return (c: Context) => c.json(listReports(ctx, reportListQuerySchema.parse(c.req.query())));
}

export function getAdminReport(ctx: AppContext) {
  return (c: Context) => c.json(getReport(ctx, pathParam(c, "id")));
}

export function postDismiss(ctx: AppContext) {
  return async (c: Context) => c.json(dismissReport(ctx, currentUser(c).id, pathParam(c, "id"), await actionBody(c)));
}

export function postResolve(ctx: AppContext) {
  return async (c: Context) => c.json(resolveReport(ctx, currentUser(c).id, pathParam(c, "id"), await actionBody(c)));
}

export function postMakePrivate(ctx: AppContext) {
  return async (c: Context) => c.json(makeReportedPrivate(ctx, currentUser(c).id, pathParam(c, "id"), await actionBody(c)));
}

export function postSuspendOwner(ctx: AppContext) {
  return async (c: Context) => c.json(await suspendReportedOwner(ctx, currentUser(c).id, pathParam(c, "id"), await actionBody(c)));
}
