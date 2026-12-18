import type { Context } from "hono";
import type { AppContext } from "../context";
import { branding } from "@risu/shared/branding";
import { logDownloadQuerySchema, logListQuerySchema } from "@risu/shared/log";
import { currentUser } from "../lib/auth/permissions";
import { listLogEntries, logLines } from "../lib/logging/logQueries";

export function getLogs(ctx: AppContext) {
  return (c: Context) => c.json(listLogEntries(ctx.db, logListQuerySchema.parse(c.req.query())));
}

/** The matching entries as a file, oldest first: NDJSON (one JSON object per line) or the console's text lines */
export function getLogDownload(ctx: AppContext) {
  return (c: Context) => {
    const { format, ...filter } = logDownloadQuerySchema.parse(c.req.query());
    ctx.log.info("admin", "Log entries downloaded", { userId: currentUser(c).id, format });
    const lines = logLines(ctx.db, filter, format);
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        const next = lines.next();
        if (next.done) {
          controller.close();
        } else {
          controller.enqueue(encoder.encode(next.value));
        }
      },
    });
    const stamp = new Date().toISOString().replaceAll(/[:.]/g, "-");
    const extension = format === "ndjson" ? "ndjson" : "log";
    return c.body(body, 200, {
      "Content-Type": format === "ndjson" ? "application/x-ndjson; charset=utf-8" : "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${branding.dockerImage}-logs-${stamp}.${extension}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
  };
}
