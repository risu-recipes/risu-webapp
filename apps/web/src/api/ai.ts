import type { AdminAi, AiAvailability, AiChatAnswer, AiChatInput, AiConnectionInput, AiImportResult, AiModel, AiPlanAnswer, AiPlanInput, AiSettingsInput } from "@risu/shared/ai";
import { request } from "./client";

export function getAi(): Promise<AiAvailability> {
  return request("/ai");
}

/** Nothing is saved */
export function importWithAi(input: { text: string; files: Blob[] }, signal: AbortSignal): Promise<AiImportResult> {
  const form = new FormData();
  form.set("text", input.text);
  for (const file of input.files) form.append("files", file);
  return request("/ai/import", { method: "POST", body: form, signal });
}

/** Nothing is saved */
export function chatWithAi(chat: AiChatInput, files: Blob[], signal: AbortSignal): Promise<AiChatAnswer> {
  const form = new FormData();
  form.set("chat", JSON.stringify(chat));
  for (const file of files) form.append("files", file);
  return request("/ai/chat", { method: "POST", body: form, signal });
}

/** Nothing is planned yet, see `addMeals` */
export function planWithAi(plan: AiPlanInput, signal: AbortSignal): Promise<AiPlanAnswer> {
  return request("/ai/plan", { method: "POST", body: plan, signal });
}

export function getAdminAi(): Promise<AdminAi> {
  return request("/admin/ai");
}

export function saveAdminAi(settings: AiSettingsInput): Promise<AdminAi> {
  return request("/admin/ai", { method: "PUT", body: settings });
}

export async function listAiModels(connection: AiConnectionInput): Promise<AiModel[]> {
  return (await request<{ models: AiModel[] }>("/admin/ai/models", { method: "POST", body: connection })).models;
}

export async function removeAdminAi(): Promise<void> {
  await request("/admin/ai", { method: "DELETE" });
}
