import { describe, expect, it } from "vitest";
import {
  hasErrors,
  validateEmail,
  validateEmailChange,
  validateLoginForm,
  validateMaxLength,
  validatePassword,
  validatePasswordChange,
  validatePasswordConfirmation,
  validateRegisterForm,
  validateResetForm,
  validateSignUpForm,
} from "./validation";

describe("validateEmail", () => {
  it("requires a value", () => {
    expect(validateEmail("")).toBe("Email is required");
  });

  it("rejects malformed addresses", () => {
    expect(validateEmail("jan@")).toBe("Please enter a valid email address");
    expect(validateEmail("jan@example")).toBe(
      "Please enter a valid email address"
    );
  });

  it("accepts a valid address", () => {
    expect(validateEmail("jan@example.com")).toBe("");
  });
});

describe("validatePassword", () => {
  it("requires at least 8 characters", () => {
    expect(validatePassword("")).toBe("Password is required");
    expect(validatePassword("12345")).toBe(
      "Password must be at least 8 characters"
    );
    expect(validatePassword("12345678")).toBe("");
  });

  it("allows as many characters as the server", () => {
    expect(validatePassword("x".repeat(128))).toBe("");
    expect(validatePassword("x".repeat(129))).toBe("Use at most 128 characters");
  });
});

describe("validatePasswordConfirmation", () => {
  it("requires a matching confirmation", () => {
    expect(validatePasswordConfirmation("secret-one", "")).toBe(
      "Please confirm your password"
    );
    expect(validatePasswordConfirmation("secret-one", "secret-two")).toBe(
      "Passwords do not match"
    );
    expect(validatePasswordConfirmation("secret-one", "secret-one")).toBe("");
  });
});

describe("hasErrors", () => {
  it("is true when any message is set", () => {
    expect(hasErrors({ a: "", b: "oops" })).toBe(true);
    expect(hasErrors({ a: "", b: "" })).toBe(false);
  });
});

describe("validateLoginForm", () => {
  it("reports email and password separately", () => {
    expect(validateLoginForm("", "")).toEqual({
      email: "Email is required",
      password: "Password is required",
    });
    expect(validateLoginForm("jan@example.com", "12345")).toEqual({
      email: "",
      password: "Password must be at least 8 characters",
    });
  });

  it("has no errors for valid input", () => {
    expect(hasErrors(validateLoginForm("jan@example.com", "secret-one"))).toBe(false);
  });
});

describe("validateRegisterForm", () => {
  it("adds the confirmation check", () => {
    expect(validateRegisterForm("jan@example.com", "secret-one", "secret-two")).toEqual({
      email: "",
      password: "",
      confirmPassword: "Passwords do not match",
    });
  });

  it("checks the confirmation against the password even when it is invalid", () => {
    expect(validateRegisterForm("bad", "123", "123")).toEqual({
      email: "Please enter a valid email address",
      password: "Password must be at least 8 characters",
      confirmPassword: "",
    });
  });

  it("has no errors for valid input", () => {
    expect(hasErrors(validateRegisterForm("jan@example.com", "secret-one", "secret-one"))).toBe(false);
  });
});

describe("validatePasswordChange", () => {
  it("requires the current password but not its length", () => {
    expect(validatePasswordChange("", "secret-one", "secret-one")).toEqual({
      current: "Current password is required",
      new: "",
      confirm: "",
    });
    expect(validatePasswordChange("x", "secret-one", "secret-one").current).toBe("");
  });

  it("validates the new password and its confirmation", () => {
    expect(validatePasswordChange("old", "123", "")).toEqual({
      current: "",
      new: "Password must be at least 8 characters",
      confirm: "Please confirm your password",
    });
    expect(validatePasswordChange("old", "secret-one", "secret-two").confirm).toBe("Passwords do not match");
  });
});

describe("validateEmailChange", () => {
  it("requires a valid new email", () => {
    expect(validateEmailChange("")).toEqual({ email: "Email is required" });
    expect(validateEmailChange("nope").email).toBe("Please enter a valid email address");
    expect(hasErrors(validateEmailChange("new@example.com"))).toBe(false);
  });
});

describe("validateSignUpForm", () => {
  it("also requires a name", () => {
    expect(validateSignUpForm("  ", "jan@example.com", "12345678", "12345678")).toEqual({
      displayName: "Name is required",
      email: "",
      password: "",
      confirmPassword: "",
    });
  });

  it("reports a password that does not match", () => {
    expect(validateSignUpForm("Jan", "jan@example.com", "12345678", "1234567x").confirmPassword).toBe("Passwords do not match");
  });

  it("keeps the name to the server's 50 characters", () => {
    expect(validateSignUpForm("x".repeat(50), "jan@example.com", "12345678", "12345678").displayName).toBe("");
    expect(validateSignUpForm("x".repeat(51), "jan@example.com", "12345678", "12345678").displayName).toBe("Use at most 50 characters");
  });
});

describe("validateResetForm", () => {
  it("accepts a matching password", () => {
    expect(hasErrors(validateResetForm("12345678", "12345678"))).toBe(false);
  });

  it("rejects a short password and a mismatch", () => {
    expect(validateResetForm("123", "").password).toBe("Password must be at least 8 characters");
    expect(validateResetForm("12345678", "x").confirmPassword).toBe("Passwords do not match");
  });
});

describe("validateMaxLength", () => {
  it("counts the trimmed value", () => {
    expect(validateMaxLength(`  ${"x".repeat(5)}  `, 5)).toBe("");
    expect(validateMaxLength("x".repeat(6), 5)).toBe("Use at most 5 characters");
  });
});
