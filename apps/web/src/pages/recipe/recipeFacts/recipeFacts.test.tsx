import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { makeRecipe } from "../../../test/recipeFixtures";
import { RecipeFacts } from "./recipeFacts";

const recipe = makeRecipe({ prepTime: 300, cookingTime: 900, difficulty: 1, rating: 4, visibility: "public", community: { average: 4.8, count: 5, mine: null } });
const facts = (container: HTMLElement) => [...container.querySelectorAll(".recipe-facts > span")].map((fact) => fact.textContent);

describe("recipeFacts", () => {
  it("says the total time, the level and the owner's own rating in one line", () => {
    const { container } = render(<RecipeFacts recipe={recipe} isOwner />);
    expect(facts(container)).toEqual(["20 min", "Easy", "Rating★ 4.0"]);
  });

  it("shows others the community's rating, on public recipes only", () => {
    const { container, rerender } = render(<RecipeFacts recipe={recipe} isOwner={false} />);
    expect(facts(container)).toEqual(["20 min", "Easy", "Community★ 4.8"]);
    rerender(<RecipeFacts recipe={{ ...recipe, visibility: "household" }} isOwner={false} />);
    expect(facts(container)).toEqual(["20 min", "Easy"]);
  });

  it("leaves out what is not filled in", () => {
    const { container } = render(<RecipeFacts recipe={{ ...recipe, prepTime: 0, cookingTime: 0, difficulty: 0, rating: null }} isOwner><span>Cooked 2×</span></RecipeFacts>);
    expect(facts(container)).toEqual(["Cooked 2×"]);
  });

  it("tells preparing and cooking apart when the time is tapped", async () => {
    render(<RecipeFacts recipe={recipe} isOwner />);
    const time = screen.getByRole("button", { name: "20 min" });
    // The chevron says that it can be tapped
    expect(time.querySelector("svg")).toBeTruthy();
    await userEvent.click(time);
    const parts = within(await screen.findByRole("dialog", { name: "Time" }));
    expect(parts.getByText("Prep").nextElementSibling?.textContent).toBe("5 min");
    expect(parts.getByText("Cook").nextElementSibling?.textContent).toBe("15 min");
  });
});
