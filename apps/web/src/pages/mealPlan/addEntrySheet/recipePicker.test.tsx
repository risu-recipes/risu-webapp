import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { makeOverview } from "../../../test/recipeFixtures";
import { RecipePicker } from "./recipePicker";

vi.mock("../../../hooks/useLibrary", () => ({
  useLibrary: () => ({ recipes: [makeOverview({ id: "r1", title: "Soup" })], stubs: [], isLoading: false, isError: false, retry: vi.fn() }),
}));

describe("recipe picker", () => {
  it("does not focus the search field, so the phone keyboard stays closed until it is tapped", () => {
    render(<RecipePicker isShared={false} isPending={false} onPick={vi.fn()} />);
    const search = screen.getByRole("searchbox", { name: "Search recipes" });
    expect(document.activeElement).not.toBe(search);
  });
});
