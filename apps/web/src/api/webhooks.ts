import type { CreatedWebhook, Webhook, WebhookDelivery, WebhookDetail, WebhookInput, WebhookPatch } from "@risu/shared/webhook";
import { request } from "./client";

const webhookPath = (id: string) => `/webhooks/${encodeURIComponent(id)}`;

export async function listWebhooks(): Promise<Webhook[]> {
  return (await request<{ webhooks: Webhook[] }>("/webhooks")).webhooks;
}

export function getWebhook(id: string): Promise<WebhookDetail> {
  return request(webhookPath(id));
}

/** The answer holds the signing secret, which is never shown again */
export function createWebhook(input: WebhookInput): Promise<CreatedWebhook> {
  return request("/webhooks", { method: "POST", body: input });
}

export async function updateWebhook(id: string, patch: WebhookPatch): Promise<Webhook> {
  return (await request<{ webhook: Webhook }>(webhookPath(id), { method: "PATCH", body: patch })).webhook;
}

export function deleteWebhook(id: string): Promise<void> {
  return request(webhookPath(id), { method: "DELETE" });
}

export function regenerateWebhookSecret(id: string): Promise<CreatedWebhook> {
  return request(`${webhookPath(id)}/regenerate-secret`, { method: "POST" });
}

/** Sends a ping once and answers with how it went */
export async function sendTestWebhook(id: string): Promise<WebhookDelivery> {
  return (await request<{ delivery: WebhookDelivery }>(`${webhookPath(id)}/test`, { method: "POST" })).delivery;
}
