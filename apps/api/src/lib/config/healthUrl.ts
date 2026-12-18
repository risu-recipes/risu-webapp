const wildcardHosts = new Set(["0.0.0.0", "::", "[::]"]);

/**
 * The health endpoint of the running server, reached from inside its container. A server bound to
 * every address is asked on IPv4 loopback, which also answers when it listens on `::`.
 */
export function healthUrl(server: { readonly host: string; readonly port: number }): string {
  let host = server.host;
  if (wildcardHosts.has(host)) {
    host = "127.0.0.1";
  } else if (host.includes(":") && !host.startsWith("[")) {
    host = `[${host}]`;
  }
  return `http://${host}:${server.port}/api/v1/health`;
}
