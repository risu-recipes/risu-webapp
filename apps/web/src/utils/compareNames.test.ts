import { afterEach, describe, expect, it, vi } from "vitest";
import { compareNames } from "./compareNames";

const mocks = vi.hoisted(() => ({ locale: "en" }));

vi.mock("../i18n/i18n", () => ({ intlLocale: () => mocks.locale }));

describe("compareNames", () => {
  afterEach(() => {
    mocks.locale = "en";
  });

  it("sorts without a look at the case, umlauts with their letter", () => {
    expect(["Zucchini", "apple", "Öl", "Orange"].sort(compareNames)).toEqual(["apple", "Öl", "Orange", "Zucchini"]);
  });

  it("follows the language of the app", () => {
    mocks.locale = "sv";
    expect(["Zucchini", "Öl", "Orange"].sort(compareNames)).toEqual(["Orange", "Zucchini", "Öl"]);
  });
});
