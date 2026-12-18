import type { Label, LabelInput, LabelPatch } from "@risu/shared/label";
import { request } from "./client";

export function listLabels(): Promise<Label[]> {
  return request("/labels");
}

export function createLabel(input: LabelInput): Promise<Label> {
  return request("/admin/labels", { method: "POST", body: input });
}

export function updateLabel(id: string, patch: LabelPatch): Promise<Label> {
  return request(`/admin/labels/${encodeURIComponent(id)}`, { method: "PATCH", body: patch });
}

export function deleteLabel(id: string): Promise<void> {
  return request(`/admin/labels/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** Every label id in the new order */
export function setLabelOrder(ids: string[]): Promise<Label[]> {
  return request("/admin/labels/order", { method: "PUT", body: { ids } });
}
