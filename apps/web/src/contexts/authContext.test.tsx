import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../api/client";
import { AuthProvider, useAuth } from "./authContext";

const mocks = vi.hoisted(() => ({ getMe: vi.fn(), signOutOfSession: vi.fn() }));

vi.mock("../api/me", () => ({ getMe: mocks.getMe }));
vi.mock("../api/auth", () => ({ signOutOfSession: mocks.signOutOfSession }));

const user = { id: "u1", role: "user", displayName: "Jan" };

function Probe() {
  const { user: current, userLoggedIn, isLoading, isAdmin, isBanned, loadFailed, signOut, refresh, retry } = useAuth();
  return (
    <div>
      <p>{isLoading ? "loading" : "ready"}</p>
      <p>{userLoggedIn ? `in:${current?.id}` : "out"}</p>
      <p>{isAdmin ? "admin" : "no admin"}</p>
      <p>{isBanned ? "banned" : "not banned"}</p>
      <p>{loadFailed ? "failed" : "not failed"}</p>
      <button onClick={() => void signOut()}>sign out</button>
      <button onClick={() => void refresh()}>refresh</button>
      <button onClick={() => void retry()}>retry</button>
    </div>
  );
}

const renderProbe = () =>
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>
  );

describe("authProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("is loading until the session is read, then has the user", async () => {
    mocks.getMe.mockResolvedValue(user);
    renderProbe();
    expect(screen.getByText("loading")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("ready")).toBeTruthy());
    expect(screen.getByText("in:u1")).toBeTruthy();
    expect(screen.getByText("no admin")).toBeTruthy();
  });

  it("knows an admin", async () => {
    mocks.getMe.mockResolvedValue({ ...user, role: "admin" });
    renderProbe();
    await waitFor(() => expect(screen.getByText("admin")).toBeTruthy());
  });

  it("treats no session as a visitor", async () => {
    mocks.getMe.mockResolvedValue(null);
    renderProbe();
    await waitFor(() => expect(screen.getByText("ready")).toBeTruthy());
    expect(screen.getByText("out")).toBeTruthy();
  });

  it("tells a session it could not read from a visitor", async () => {
    mocks.getMe.mockRejectedValue(new ApiRequestError(500, "internal", "boom"));
    renderProbe();
    await waitFor(() => expect(screen.getByText("ready")).toBeTruthy());
    expect(screen.getByText("failed")).toBeTruthy();
    expect(screen.getByText("not banned")).toBeTruthy();
  });

  it("reads the session again on retry, loading meanwhile", async () => {
    mocks.getMe.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(user);
    renderProbe();
    await waitFor(() => expect(screen.getByText("failed")).toBeTruthy());
    await act(async () => screen.getByText("retry").click());
    await waitFor(() => expect(screen.getByText("in:u1")).toBeTruthy());
    expect(screen.getByText("not failed")).toBeTruthy();
    expect(screen.getByText("ready")).toBeTruthy();
  });

  it("keeps a signed-in user when a later read of the session fails", async () => {
    mocks.getMe.mockResolvedValueOnce(user).mockRejectedValueOnce(new Error("offline"));
    renderProbe();
    await waitFor(() => expect(screen.getByText("in:u1")).toBeTruthy());
    await act(async () => screen.getByText("refresh").click());
    await waitFor(() => expect(screen.getByText("failed")).toBeTruthy());
    expect(screen.getByText("in:u1")).toBeTruthy();
  });

  it("knows a banned account by the 403 of the session", async () => {
    mocks.getMe.mockRejectedValue(new ApiRequestError(403, "forbidden", "This account is banned"));
    renderProbe();
    await waitFor(() => expect(screen.getByText("banned")).toBeTruthy());
    expect(screen.getByText("out")).toBeTruthy();
  });

  it("is not banned when the server is merely unreachable", async () => {
    mocks.getMe.mockRejectedValue(new ApiRequestError(0, "network", "offline"));
    renderProbe();
    await waitFor(() => expect(screen.getByText("ready")).toBeTruthy());
    expect(screen.getByText("not banned")).toBeTruthy();
  });

  it("answers refresh with the user, or the last known one when the session cannot be read", async () => {
    mocks.getMe.mockResolvedValueOnce(null).mockResolvedValueOnce(user).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(null);
    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => expect(await result.current.refresh()).toEqual(user));
    await act(async () => expect(await result.current.refresh()).toEqual(user));
    await act(async () => expect(await result.current.refresh()).toBeNull());
  });

  it("reads the user again on refresh", async () => {
    mocks.getMe.mockResolvedValueOnce(null).mockResolvedValueOnce(user);
    renderProbe();
    await waitFor(() => expect(screen.getByText("out")).toBeTruthy());
    await act(async () => screen.getByText("refresh").click());
    await waitFor(() => expect(screen.getByText("in:u1")).toBeTruthy());
  });

  it("ends the session and reloads the app at the start page", async () => {
    mocks.getMe.mockResolvedValue(user);
    mocks.signOutOfSession.mockResolvedValue(undefined);
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    renderProbe();
    await waitFor(() => expect(screen.getByText("in:u1")).toBeTruthy());
    await act(async () => screen.getByText("sign out").click());
    expect(mocks.signOutOfSession).toHaveBeenCalled();
    expect(assign).toHaveBeenCalledWith("/");
    vi.unstubAllGlobals();
  });
});
