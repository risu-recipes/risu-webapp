import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeCollectionSummary } from "../../test/collectionFixtures";
import { ProfileCollections } from "./profileCollections";

const mocks = vi.hoisted(() => ({ listPublicCollections: vi.fn() }));

vi.mock("../../contexts/authContext", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("../../api/collections", () => ({ listPublicCollections: mocks.listPublicCollections }));

const renderSection = () =>
  render(
    <MemoryRouter>
      <ProfileCollections ownerId="u2" />
    </MemoryRouter>
  );

describe("profile collections", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lists the public collections of the owner", async () => {
    mocks.listPublicCollections.mockResolvedValue({ items: [makeCollectionSummary({ name: "Baking", owner: { id: "u2", username: "leo", displayName: "Leo" }, visibility: "public" })], total: 1, page: 1, pageSize: 24 });
    renderSection();
    expect(await screen.findByText("Baking")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Collections" })).toBeTruthy();
    expect(mocks.listPublicCollections).toHaveBeenCalledWith({ ownerId: "u2", pageSize: 24 });
  });

  it("renders nothing without public collections", async () => {
    mocks.listPublicCollections.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 24 });
    const { container } = renderSection();
    await vi.waitFor(() => expect(mocks.listPublicCollections).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });
});
