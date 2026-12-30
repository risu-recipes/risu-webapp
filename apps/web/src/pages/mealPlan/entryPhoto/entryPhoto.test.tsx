import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EntryPhoto } from "./entryPhoto";

vi.mock("@/hooks/useCategories", () => ({
  useCategories: () => [
    { id: "c-soup", name: "Soup", icon: "soup", tint: null },
    { id: "c-fish", name: "Fish", icon: "fish", tint: null },
  ],
}));

const recipe = { id: "r1", title: "Lentil soup", hasCover: false, coverThumbUrl: null, coverPosition: { x: 50, y: 50 }, imageVersion: 0 };

describe("entry photo", () => {
  it("shows the icon of the recipe's first category instead of the pot", () => {
    const { container } = render(<EntryPhoto recipe={{ ...recipe, categoryIds: ["c-soup", "c-fish"] }} className="size-10" />);
    expect(container.querySelector(".lucide-soup")).not.toBeNull();
    expect(container.querySelector(".lucide-cooking-pot")).toBeNull();
  });

  it("falls back to the pot for a recipe without a known category", () => {
    const { container } = render(<EntryPhoto recipe={{ ...recipe, categoryIds: ["gone"] }} className="size-10" />);
    expect(container.querySelector(".lucide-cooking-pot")).not.toBeNull();
  });

  it("shows the cover when there is one", () => {
    const { container } = render(<EntryPhoto recipe={{ ...recipe, hasCover: true, categoryIds: ["c-soup"] }} className="size-10" />);
    expect(container.querySelector("img")).not.toBeNull();
    expect(container.querySelector(".lucide-soup")).toBeNull();
  });

  it("takes the picture of a planned copy from its own address", () => {
    const { container } = render(<EntryPhoto recipe={{ ...recipe, hasCover: true, coverThumbUrl: "/api/v1/meal-plan/recipes/c1/images/cover-thumb", categoryIds: [] }} className="size-10" />);
    expect(container.querySelector("img")?.getAttribute("src")).toBe("/api/v1/meal-plan/recipes/c1/images/cover-thumb");
  });
});
