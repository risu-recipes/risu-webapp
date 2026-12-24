import { expect, it } from "vitest";
import { verificationErrorMessage } from "./verificationErrorMessage";

it("tells an expired link from one that does not work", () => {
  expect(verificationErrorMessage("TOKEN_EXPIRED")).toMatch(/has expired/);
  expect(verificationErrorMessage("INVALID_TOKEN")).toMatch(/does not work/);
  expect(verificationErrorMessage("USER_NOT_FOUND")).toMatch(/does not work/);
});
