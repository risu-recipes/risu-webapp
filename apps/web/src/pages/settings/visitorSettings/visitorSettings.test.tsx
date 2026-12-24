import type { PublicInstance } from "@risu/shared/instance";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { testInstance } from "../../../test/instanceFixtures";
import { VisitorSettings } from "./visitorSettings";

const mocks = vi.hoisted(() => ({ instance: null as PublicInstance | null }));

vi.mock("../../../hooks/useInstance", () => ({ useInstance: () => ({ instance: mocks.instance, isLoading: false, isError: false }) }));

const renderSettings = () =>
  render(
    <MemoryRouter>
      <VisitorSettings />
    </MemoryRouter>
  );

describe("visitor settings", () => {
  beforeEach(() => {
    mocks.instance = testInstance();
  });

  it("offers log in, create account, theme and language", () => {
    renderSettings();
    expect(screen.getByRole("link", { name: "Log in" }).getAttribute("href")).toBe("/login");
    expect(screen.getByRole("link", { name: "Create account" }).getAttribute("href")).toBe("/register");
    // The same App card as with an account, without the units (they are saved with an account)
    expect(screen.getByText("App")).toBeTruthy();
    expect(screen.getByRole("option", { name: /^Theme/ }).textContent).toContain("System");
    expect(screen.getByRole("option", { name: /^Language/ }).textContent).toContain("English");
    expect(screen.queryByRole("option", { name: /^Units/ })).toBeNull();
  });

  it("leaves out create account unless registration is open", () => {
    mocks.instance = testInstance({ registration: "invite" });
    renderSettings();
    expect(screen.queryByRole("link", { name: "Create account" })).toBeNull();
  });

  it("has no account, data or admin sections", () => {
    renderSettings();
    expect(screen.queryByText("Your recipes")).toBeNull();
    expect(screen.queryByText("Admin")).toBeNull();
  });
});
