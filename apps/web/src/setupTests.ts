import { i18n } from "./i18n/i18n";
import "@testing-library/jest-dom";

// Tests check the English texts, whatever language the machine runs in
beforeAll(async () => {
  await i18n.changeLanguage("en");
});

// jsdom does not scroll (and the scripts' tests run without a DOM)
if (typeof Element !== "undefined") Element.prototype.scrollIntoView ??= () => {};
if (typeof window !== "undefined") window.scrollTo = (() => {}) as typeof window.scrollTo;
