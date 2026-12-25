import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "./client";
import { deleteAccount, exportMyData, getMe, removeAvatar, updatePreferences, updateProfile, uploadAvatar } from "./me";

const mocks = vi.hoisted(() => ({ request: vi.fn(), saveUrl: vi.fn() }));

vi.mock("../utils/download/saveUrl", () => ({ saveUrl: mocks.saveUrl }));

vi.mock("./client", async (importOriginal) => ({ ...(await importOriginal<typeof import("./client")>()), request: mocks.request }));

describe("getMe", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns the user", async () => {
    mocks.request.mockResolvedValue({ user: { id: "u1" } });
    expect(await getMe()).toEqual({ id: "u1" });
    expect(mocks.request).toHaveBeenCalledWith("/me");
  });

  it("returns null without a session", async () => {
    mocks.request.mockRejectedValue(new ApiRequestError(401, "unauthorized", "No session"));
    expect(await getMe()).toBeNull();
  });

  it("fails for any other error", async () => {
    mocks.request.mockRejectedValue(new ApiRequestError(500, undefined, "Broken"));
    await expect(getMe()).rejects.toMatchObject({ status: 500 });
  });
});

describe("account changes", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends only the changed preferences and returns the user", async () => {
    mocks.request.mockResolvedValue({ user: { id: "u1", theme: "dark" } });
    expect(await updatePreferences({ theme: "dark" })).toEqual({ id: "u1", theme: "dark" });
    expect(mocks.request).toHaveBeenCalledWith("/me/preferences", { method: "PATCH", body: { theme: "dark" } });
  });

  it("saves the profile", async () => {
    mocks.request.mockResolvedValue({ user: { id: "u1" } });
    await updateProfile({ displayName: "Ada", bio: "" });
    expect(mocks.request).toHaveBeenCalledWith("/me/profile", { method: "PATCH", body: { displayName: "Ada", bio: "" } });
  });

  it("uploads the avatar as it is and returns its URL", async () => {
    mocks.request.mockResolvedValue({ image: "/api/v1/images/avatars/u1?v=1" });
    const image = new Blob(["x"], { type: "image/webp" });
    expect(await uploadAvatar(image)).toBe("/api/v1/images/avatars/u1?v=1");
    expect(mocks.request).toHaveBeenCalledWith("/me/avatar", { method: "PUT", body: image });
  });

  it("removes the avatar", async () => {
    await removeAvatar();
    expect(mocks.request).toHaveBeenCalledWith("/me/avatar", { method: "DELETE" });
  });

  it("deletes the account with or without a password", async () => {
    await deleteAccount("secret");
    expect(mocks.request).toHaveBeenLastCalledWith("/me/delete", { method: "POST", body: { password: "secret" } });
    await deleteAccount();
    expect(mocks.request).toHaveBeenLastCalledWith("/me/delete", { method: "POST", body: {} });
  });
});

describe("exportMyData", () => {
  beforeEach(() => vi.clearAllMocks());

  it("leaves the zip to the browser as a link, once the server says the export would start", async () => {
    mocks.request.mockResolvedValue(undefined);
    await exportMyData();
    expect(mocks.request).toHaveBeenCalledWith("/me/export/check");
    expect(mocks.saveUrl).toHaveBeenCalledWith("/api/v1/me/export", "risu-export.zip");
  });

  it("follows no link when the export would be refused", async () => {
    mocks.request.mockRejectedValue(new ApiRequestError(429, "rate_limited", "Slow down"));
    await expect(exportMyData()).rejects.toMatchObject({ code: "rate_limited" });
    expect(mocks.saveUrl).not.toHaveBeenCalled();
  });
});
