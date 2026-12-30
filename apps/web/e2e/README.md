# End-to-end tests

Playwright specs that run the production setup: the real API (Bun) serves the built web
app, with a temporary data folder that is removed afterwards. `pnpm e2e` builds the web
app, starts the server on port 3100 (or `RISU_E2E_PORT`) and runs the specs in a phone-sized and a desktop
Chromium.

```
pnpm e2e                       # from the repo root
pnpm --filter @risu/web e2e      # same, inside the web app
```

Locally, point Playwright at the system browser instead of downloading one:

```
PLAYWRIGHT_CHROMIUM_PATH=/usr/bin/chromium pnpm e2e   # the path of your system Chromium
```

CI installs Chromium with `playwright install --with-deps chromium` and uploads the
report when a run fails.

The `setup` project (`instance.setup.ts`) runs first. It goes through the first-run setup of the empty instance, which
creates the administrator. The phone (`mobile`) and `desktop` projects depend on it, so any spec also runs on its own
(`pnpm e2e e2e/recipes.spec.ts`) and file names do not matter. The two projects then run one after the other
(`workers: 1`) on the same server and data.

`flow.spec.ts` covers the main flow against the real API: a recipe with a photo, the shopping list, signing out and in
again. Specs run in the phone project only, except that tests tagged `@desktop` run on the desktop layout too.
`desktop.spec.ts` is the exception and runs only on desktop. It covers a few key journeys on the wide layout (top bar,
modal dialogs) with an account of its own.

The auth specs (`invite`, `twoFactor`, `resetPassword`, `visitor`) build on the administrator the setup project makes.
They create accounts and invites through the API (`support/api.ts`; `support/totp.ts` computes authenticator codes) and
then click through the screens. Rate limiting is off for the e2e server, since every spec signs in from the same address.

`forgotPassword.spec.ts` needs a server that can send mail. The shared server cannot, on purpose: with mail set up, an
admin's reset link is mailed instead of shown. The spec therefore starts a second server (`support/ownInstance.ts`) with
SMTP pointed at a small in-process sink (`support/smtpSink.ts`) and reads the link from the mail.

`demo.spec.ts` prepares an account on a server of its own, then starts it again in demo mode on the same data folder.

`communities.spec.ts` starts a second server too and connects the shared one to it. It talks to the second one over the
API only, as both share the cookies of `localhost`.

The account and admin specs (`manageInvites`, `manageUsers`, `manageCategoriesLabels`, `manageLogs`, `shoppingList`,
`accountSettings`, `settingsPreferences`, `settingsProfile`, `settingsDeleteAccount`, `recipeEditor`, `adminFoods`,
`mealPlanHousehold`, `dietaryNeeds`, `recipeSources`, `discoverInPlan`, `dataImport`) sign in through the login page, either as the admin or as an account they create
through the API. `support/ui.ts` has the sign-in helper.

The sharing and integrations specs (`settingsShareLinks`, `settingsNotifications`, `settingsApiKeys`,
`settingsMcpConnect`, `settingsWebhooks`) also build on that instance. They:

- make share links and read them logged out
- let a report notify the admin
- call the API with a key
- connect an MCP client over OAuth (registration, login and consent in the browser, the code caught at the client's
  loopback address with `page.route`, then MCP calls with the token)
- receive a webhook test on a receiver the spec starts itself

In CI a failed test is retried once. If it passes on the retry, the run is green, but the flaky reporter
(`support/flakyReporter.ts`) lists it as a warning and in the job summary.

Layout:

- `playwright.config.ts` (in `apps/web`) starts the server
- `instance.setup.ts` is the setup project
- `global-setup.ts` removes the data folder after the run
- `support/e2eEnv.ts` holds the server settings

Prefer `getByRole` / `getByLabel` over CSS selectors.
