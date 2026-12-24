import type { PublicInstance } from "@risu/shared/instance";
import { RouterProvider } from "@heroui/react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { testInstance } from "../../../test/instanceFixtures";
import { Apps } from "./apps";

const mocks = vi.hoisted(() => ({ navigate: vi.fn(), instance: null as PublicInstance | null }));

vi.mock("../../../hooks/useInstance", () => ({ useInstance: () => ({ instance: mocks.instance, isLoading: false, isError: false }) }));

const renderApps = () =>
  render(
    <MemoryRouter>
      <RouterProvider navigate={mocks.navigate}>
        <Apps />
      </RouterProvider>
    </MemoryRouter>
  );

describe("apps and automations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.instance = testInstance();
  });

  it("is titled Apps & automations and leads to API keys, webhooks and connecting an AI", () => {
    renderApps();
    expect(screen.getByRole("heading", { level: 1, name: "Apps & automations" })).toBeTruthy();
    for (const [name, path] of [["API keys", "/settings/api-keys"], ["Webhooks", "/settings/webhooks"], ["Connect an AI", "/settings/mcp"]]) {
      const row = screen.getByRole("option", { name });
      expect(row.getAttribute("href")).toBe(path);
      fireEvent.click(row);
      expect(mocks.navigate.mock.lastCall?.[0]).toBe(path);
    }
  });

  it("greys out what the server has turned off, with a hint", () => {
    mocks.instance = testInstance({ apiEnabled: false, webhooksEnabled: true });
    renderApps();
    for (const name of ["API keys", "Connect an AI"]) {
      const row = screen.getByRole("option", { name: new RegExp(name) });
      expect(row.getAttribute("aria-disabled")).toBe("true");
      expect(row.textContent).toContain("Turned off on this server");
      fireEvent.click(row);
    }
    expect(screen.getByRole("option", { name: "Webhooks" }).getAttribute("aria-disabled")).toBeNull();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
});
