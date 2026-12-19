import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n, LANGUAGE_STORAGE_KEY } from "../../i18n/i18n";
import { LanguageSelect } from "./languageSelect";

describe("languageSelect", () => {
  afterEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage("en");
  });

  it("switches the app language and keeps the choice on this device, over the instance default", async () => {
    const onChanged = vi.fn();
    render(<LanguageSelect onChanged={onChanged} />);
    await userEvent.click(screen.getByRole("button", { name: /Language/ }));
    await userEvent.click(await screen.findByRole("option", { name: "Deutsch" }));
    // The German texts load in the background first
    await waitFor(() => expect(i18n.resolvedLanguage).toBe("de"));
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("de");
    expect(onChanged).toHaveBeenCalledWith("de");
  });
});
