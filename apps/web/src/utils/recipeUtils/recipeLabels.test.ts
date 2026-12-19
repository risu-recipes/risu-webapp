import { describe, expect, it } from "vitest";
import {
  difficultyLabel,
  formatDuration,
  formatRating,
  formatRecipeMeta,
} from "./recipeLabels";

describe("difficultyLabel", () => {
  it("maps 1-5 to three levels", () => {
    expect([1, 2, 3, 4, 5].map(difficultyLabel)).toEqual([
      "Easy",
      "Easy",
      "Medium",
      "Hard",
      "Hard",
    ]);
  });

  it("treats an unset difficulty as easy", () => {
    expect(difficultyLabel(0)).toBe("Easy");
  });
});

describe("formatDuration", () => {
  it("shows minutes below an hour", () => {
    expect(formatDuration(0)).toBe("0 min");
    expect(formatDuration(35 * 60)).toBe("35 min");
  });

  it("rounds to the nearest minute, but a short time is never 0 min", () => {
    expect(formatDuration(29)).toBe("1 min");
    expect(formatDuration(90)).toBe("2 min");
  });

  it("switches to hours at 60 minutes, rounding first", () => {
    expect(formatDuration(59 * 60 + 40)).toBe("1 h");
    expect(formatDuration(3600)).toBe("1 h");
  });

  it("shows the remaining minutes after the hours", () => {
    expect(formatDuration(150 * 60)).toBe("2 h 30");
    expect(formatDuration(65 * 60)).toBe("1 h 5");
  });
});

describe("formatRating", () => {
  it("shows one decimal", () => {
    expect(formatRating(4)).toBe("★ 4.0");
    expect(formatRating(4.25)).toBe("★ 4.3");
  });

  it("leaves out recipes without a rating", () => {
    expect(formatRating(0)).toBeUndefined();
    expect(formatRating(undefined)).toBeUndefined();
  });
});

describe("formatRecipeMeta", () => {
  it("leaves out times and the difficulty that are not filled in", () => {
    expect(formatRecipeMeta({ prepTime: 0, cookingTime: 0, difficulty: 0, rating: 0 })).toEqual({
      prep: undefined,
      cook: undefined,
      total: undefined,
      level: undefined,
      rating: undefined,
    });
  });

  it("formats every part, with the total as prep plus cooking time", () => {
    expect(
      formatRecipeMeta({ prepTime: 20 * 60, cookingTime: 100 * 60, difficulty: 3, rating: 4.5 })
    ).toEqual({
      prep: "20 min",
      cook: "1 h 40",
      total: "2 h",
      level: "Medium",
      rating: "★ 4.5",
    });
  });

  it("has no rating text for an unrated recipe", () => {
    expect(
      formatRecipeMeta({ prepTime: 0, cookingTime: 0, difficulty: 1, rating: 0 }).rating
    ).toBeUndefined();
  });
});
