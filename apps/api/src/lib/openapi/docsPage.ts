type Json = Record<string, unknown>;

const escapeHtml = (text: unknown) =>
  String(text).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[char] ?? char);

const methods = ["get", "put", "post", "delete", "patch"] as const;

/** `$ref`s point into components; the page shows the name instead of repeating the schema */
function schemaText(schema: unknown): string {
  return JSON.stringify(schema, null, 2);
}

function parameterRows(parameters: Json[] | undefined): string {
  if (!parameters || parameters.length === 0) {
    return "";
  }
  const rows = parameters
    .map((p) => `<tr><td><code>${escapeHtml(p.name)}</code></td><td>${escapeHtml(p.in)}</td><td>${p.required ? "yes" : "no"}</td><td><code>${escapeHtml(JSON.stringify(p.schema))}</code></td></tr>`)
    .join("");
  return `<table><thead><tr><th>Parameter</th><th>In</th><th>Required</th><th>Schema</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function operationHtml(path: string, method: string, operation: Json): string {
  const scope = operation["x-required-scope"];
  const scopeText = scope === "open" ? "any valid key" : scope === "any_read" ? "any read scope" : [scope, ...((operation["x-also-required-scopes"] as string[] | undefined) ?? [])].join(" and ");
  const keyText = scope === null ? "session only" : `API key: ${scopeText}`;
  const security = (operation.security as Json[] | undefined) ?? [];
  const access = security.length === 0 ? "no login" : security.some((s) => Object.keys(s).length === 0) ? "login optional" : "login required";
  const body = (operation.requestBody as Json | undefined)?.content as Json | undefined;
  const bodySchema = body ? Object.values(body)[0] : undefined;
  const responses = Object.entries(operation.responses as Json)
    .map(([status, response]) => `<li><code>${escapeHtml(status)}</code> ${escapeHtml((response as Json).description ?? (response as Json).$ref ?? "")}</li>`)
    .join("");
  return `<details id="${escapeHtml(operation.operationId)}"><summary><span class="m ${method}">${method.toUpperCase()}</span> <code>${escapeHtml(path)}</code> ${escapeHtml(operation.summary)}</summary>
<p class="meta">${escapeHtml(security.length === 0 ? access : `${access}, ${keyText}`)}</p>
${operation.description ? `<p>${escapeHtml(operation.description)}</p>` : ""}
${parameterRows(operation.parameters as Json[] | undefined)}
${bodySchema ? `<h4>Request body</h4><pre>${escapeHtml(schemaText((bodySchema as Json).schema))}</pre>` : ""}
<h4>Responses</h4><ul>${responses}</ul></details>`;
}

const style = `body{font:16px/1.5 system-ui,sans-serif;max-width:60rem;margin:0 auto;padding:1rem;color:#222}
code,pre{font-family:ui-monospace,monospace;font-size:.9em}pre{background:#f4f4f4;padding:.75rem;overflow:auto}
details{border:1px solid #ddd;border-radius:6px;margin:.4rem 0;padding:.4rem .75rem}summary{cursor:pointer}
.m{display:inline-block;min-width:4.5rem;text-align:center;border-radius:4px;color:#fff;font-weight:600;font-size:.8em;padding:0 .3rem}
.get{background:#2b7a3d}.post{background:#1d5fa8}.put{background:#a86b1d}.patch{background:#7a4aa8}.delete{background:#b02a2a}
.meta{color:#555}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ddd;padding:.2rem .5rem;text-align:left}`;

/** A self-contained page (no scripts, no external files) that lists every route of the document */
export function renderDocsPage(document: Json): string {
  const info = document.info as Json;
  const paths = document.paths as Record<string, Json>;
  const sections = (document.tags as Array<{ name: string }>).map(({ name }) => {
    const items: string[] = [];
    for (const [path, item] of Object.entries(paths)) {
      for (const method of methods) {
        const operation = item[method] as Json | undefined;
        if (operation && (operation.tags as string[]).includes(name)) {
          items.push(operationHtml(path, method, operation));
        }
      }
    }
    return `<h2>${escapeHtml(name)}</h2>${items.join("\n")}`;
  });
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(info.title)} API</title><style>${style}</style></head>
<body><h1>${escapeHtml(info.title)} API <small>v${escapeHtml(info.version)}</small></h1>
<p>The machine-readable description is <a href="/api/v1/openapi.json">/api/v1/openapi.json</a> (OpenAPI 3.1).</p>
<p style="white-space:pre-line">${escapeHtml(info.description)}</p>
${sections.join("\n")}</body></html>`;
}
