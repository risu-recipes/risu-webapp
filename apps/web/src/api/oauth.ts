import type { ConnectedApp, ConnectRequest, ConsentInput, ConsentResult, DenyResult, GrantUpdate } from "@risu/shared/mcpAccess";
import { request } from "./client";

const requestPath = (id: string) => `/oauth/requests/${encodeURIComponent(id)}`;

/** The app that asks to connect; 404 once the request expired or was used */
export function getConnectRequest(id: string): Promise<ConnectRequest> {
  return request(requestPath(id));
}

export function allowConnect(id: string, input: ConsentInput): Promise<ConsentResult> {
  return request(`${requestPath(id)}/consent`, { method: "POST", body: input });
}

export function denyConnect(id: string): Promise<DenyResult> {
  return request(`${requestPath(id)}/deny`, { method: "POST", body: {} });
}

export async function listConnectedApps(): Promise<ConnectedApp[]> {
  return (await request<{ apps: ConnectedApp[] }>("/oauth/grants")).apps;
}

export async function updateConnectedApp(id: string, input: GrantUpdate): Promise<ConnectedApp> {
  return (await request<{ app: ConnectedApp }>(`/oauth/grants/${encodeURIComponent(id)}`, { method: "PATCH", body: input })).app;
}

export function disconnectApp(id: string): Promise<void> {
  return request(`/oauth/grants/${encodeURIComponent(id)}`, { method: "DELETE" });
}
