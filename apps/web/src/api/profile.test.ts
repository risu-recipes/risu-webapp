import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "./client";
import { findUserProfile } from "./profile";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock("./client", async (importOriginal) => ({ ...(await importOriginal<object>()), request: mocks.request }));

const profile = { id: "u2", username: "anna" };

describe("findUserProfile", () => {
  beforeEach(() => {
    mocks.request.mockReset();
  });

  it("looks the profile up by username", async () => {
    mocks.request.mockResolvedValue(profile);
    expect(await findUserProfile("anna")).toEqual(profile);
    expect(mocks.request).toHaveBeenCalledWith("/users/by-username/anna/profile", expect.objectContaining({ query: { page: 1, pageSize: 12 } }));
  });

  it("falls back to the id for links from before usernames", async () => {
    mocks.request.mockRejectedValueOnce(new ApiRequestError(404, "not_found", "x")).mockResolvedValueOnce(profile);
    expect(await findUserProfile("u2")).toEqual(profile);
    expect(mocks.request).toHaveBeenLastCalledWith("/users/u2/profile", expect.anything());
  });

  it("keeps the first 404 when the id is unknown too, and does not try the id on other errors", async () => {
    const notFound = new ApiRequestError(404, "not_found", "by username");
    mocks.request.mockRejectedValueOnce(notFound).mockRejectedValueOnce(new ApiRequestError(404, "not_found", "by id"));
    await expect(findUserProfile("nobody")).rejects.toBe(notFound);
    mocks.request.mockReset().mockRejectedValueOnce(new ApiRequestError(0, "network", "x"));
    await expect(findUserProfile("anna")).rejects.toMatchObject({ code: "network" });
    expect(mocks.request).toHaveBeenCalledTimes(1);
  });
});
