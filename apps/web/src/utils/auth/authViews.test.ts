import { describe, expect, it } from "vitest";
import { loginView, registerMode } from "./authViews";

const instance = {
  passwordLogin: true,
  needsSetup: false,
  emailEnabled: true,
  publicContent: true,
  registration: "open" as const,
  oidcProviders: [{ id: "google", name: "Google", icon: "globe" }],
  demo: null,
};

describe("loginView", () => {
  it("offers everything on a fully open instance", () => {
    expect(loginView(instance, false)).toEqual({
      showPasswordForm: true,
      showProviders: true,
      showForgotLink: true,
      showAdminResetHint: false,
      showBrowseLink: true,
      registerHint: "link",
    });
  });

  it("points to the admin for a reset link when there is no email", () => {
    const view = loginView({ ...instance, emailEnabled: false }, false);
    expect(view.showForgotLink).toBe(false);
    expect(view.showAdminResetHint).toBe(true);
  });

  it("sends nobody of a demo to the admin", () => {
    const demo = { email: "demo@example.com", password: "demo-password" };
    expect(loginView({ ...instance, demo }, false).showAdminResetHint).toBe(false);
    expect(loginView({ ...instance, demo, emailEnabled: false }, false).showAdminResetHint).toBe(false);
  });

  it("has no password form, forgot link or hint when password login is off", () => {
    const view = loginView({ ...instance, passwordLogin: false, emailEnabled: false }, false);
    expect(view).toMatchObject({ showPasswordForm: false, showForgotLink: false, showAdminResetHint: false });
  });

  it("hides the browse link when visitors may not see public content", () => {
    expect(loginView({ ...instance, publicContent: false }, false).showBrowseLink).toBe(false);
  });

  it("shows the register link only when registration is open or an invite is present", () => {
    expect(loginView({ ...instance, registration: "invite" }, false).registerHint).toBe("inviteOnly");
    expect(loginView({ ...instance, registration: "invite" }, true).registerHint).toBe("link");
    expect(loginView({ ...instance, registration: "closed" }, false).registerHint).toBe("closed");
  });

  it("offers no register link with an invite while registration is closed", () => {
    expect(loginView({ ...instance, registration: "closed" }, true).registerHint).toBe("closed");
  });

  it("shows no provider buttons without providers", () => {
    expect(loginView({ ...instance, oidcProviders: [] }, false).showProviders).toBe(false);
  });
});

describe("registerMode", () => {
  it("follows the instance without an invite", () => {
    expect(registerMode("open", "none")).toBe("open");
    expect(registerMode("invite", "none")).toBe("inviteOnly");
    expect(registerMode("closed", "none")).toBe("closed");
  });

  it("lets a valid invite in while registration is open or invite only", () => {
    expect(registerMode("invite", "valid")).toBe("invite");
    expect(registerMode("open", "valid")).toBe("invite");
  });

  it("shows the closed page even with an invite, because the server takes no sign-up then", () => {
    expect(registerMode("closed", "valid")).toBe("closed");
    expect(registerMode("closed", "invalid")).toBe("closed");
    expect(registerMode("closed", "loading")).toBe("closed");
  });

  it("tells a bad invite apart, even when registration is open", () => {
    expect(registerMode("open", "invalid")).toBe("inviteInvalid");
  });

  it("waits while the invite is checked", () => {
    expect(registerMode("open", "loading")).toBe("loading");
  });
});
