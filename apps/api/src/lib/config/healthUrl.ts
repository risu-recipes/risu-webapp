const wildcardHosts = new Set(["0.0.0.0", "::", "[::]"]);

/** Wildcard hosts are asked on IPv4 loopback, which also works for `::` */
export function healthUrl(server: { readonly host: string; readonly port: number }): string {
  let host = server.host;
  if (wildcardHosts.has(host)) {
    host = "127.0.0.1";
  } else if (host.includes(":") && !host.startsWith("[")) {
    host = `[${host}]`;
  }
  return `http://${host}:${server.port}/api/v1/health`;
}
