import { describe, expect, it } from "bun:test";
import { mailLocale, mailTemplates } from "./templates";

describe("mailLocale", () => {
  it("prefers the recipient's language, then the instance default, then English", () => {
    expect(mailLocale("de", "en")).toBe("de");
    expect(mailLocale("de-AT", "en")).toBe("de");
    expect(mailLocale(null, "de")).toBe("de");
    expect(mailLocale("fr", "de")).toBe("de");
    expect(mailLocale("fr", "es")).toBe("en");
    expect(mailLocale(undefined, "EN")).toBe("en");
  });
});

describe("mail templates", () => {
  const base = { instanceName: "Grandma's <Kitchen>", link: "https://recipes.example.com/x?a=1&b=2" };

  it("puts the instance name in the subject and the link in both parts", () => {
    const mail = mailTemplates.resetPassword({ ...base, locale: "en", minutes: 60 });
    expect(mail.subject).toBe("Reset your password for Grandma's <Kitchen>");
    expect(mail.text).toContain(base.link);
    expect(mail.text).toContain("60 minutes");
    expect(mail.html).toContain("href=\"https://recipes.example.com/x?a=1&amp;b=2\"");
  });

  it("escapes the instance name in the html", () => {
    const mail = mailTemplates.invite({ ...base, locale: "en", days: 7 });
    expect(mail.html).toContain("Grandma's &lt;Kitchen&gt;");
    expect(mail.html).not.toContain("<Kitchen>");
  });

  it("writes German with du", () => {
    const mail = mailTemplates.invite({ ...base, locale: "de", days: 7 });
    expect(mail.subject).toBe("Du bist zu Grandma's <Kitchen> eingeladen");
    expect(mail.text).toContain("Du wurdest eingeladen");
    expect(mail.html).toContain("lang=\"de\"");
  });

  it("names the new address in the change confirmation", () => {
    const mail = mailTemplates.confirmEmailChange({ ...base, locale: "en", newEmail: "new@example.com" });
    expect(mail.text).toContain("new@example.com");
  });

  it("has a test mail without a link", () => {
    const mail = mailTemplates.test({ instanceName: "Recipes", locale: "en" });
    expect(mail.subject).toBe("Test email from Recipes");
    expect(mail.text).not.toContain("http");
  });

  it("uses no em dashes and fills every placeholder", () => {
    for (const locale of ["en", "de"] as const) {
      const mails = [
        mailTemplates.invite({ ...base, locale, days: 3 }),
        mailTemplates.resetPassword({ ...base, locale, minutes: 60 }),
        mailTemplates.verifyEmail({ ...base, locale }),
        mailTemplates.confirmEmailChange({ ...base, locale, newEmail: "n@example.com" }),
        mailTemplates.test({ instanceName: "Recipes", locale }),
      ];
      for (const mail of mails) {
        expect(`${mail.subject}${mail.text}${mail.html}`).not.toMatch(/—|\{\w+\}/);
      }
    }
  });
});
