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

`flow.spec.ts` walks the real thing against the API: first-run setup, a recipe with a photo,
the shopping list, signing out and in again. It starts from an empty instance, so it runs
once (in the phone project) and the two projects run one after the other (`workers: 1`).

The auth specs (`invite`, `twoFactor`, `resetPassword`, `visitor`) build on the instance the flow spec
sets up, so their names sort after it. They create accounts and invites through the API
(`support/api.ts`; `support/totp.ts` computes authenticator codes) and then walk the screens. Rate limiting is
off for the e2e server, since every spec signs in from the same address.

The account and admin specs (`manageInvites`, `manageUsers`, `manageCategoriesLabels`, `manageLogs`, `shoppingList`, `securitySettings`, `settingsPreferences`,
`settingsDeleteAccount`, `recipeEditor`) sign in through the login page as the admin or as an account they make through the API, so
their names sort after `flow.spec.ts` too. `support/ui.ts` has the sign-in helper.

The sharing and integrations specs (`settingsShareLinks`, `settingsNotifications`, `settingsApiKeys`, `settingsMcpConnect`, `settingsWebhooks`) also build on that instance: they make
share links and read them logged out, let a report notify the admin, call the API with a key, connect an MCP client over OAuth
(registration, login and consent in the browser, the code caught at the client's loopback address with `page.route`, then MCP
calls with the token), and receive a webhook test on a receiver the spec starts itself.

Layout: `playwright.config.ts` (in `apps/web`) starts the server, `global-setup.ts` removes
the data folder after the run, `support/e2eEnv.ts` holds the server settings. Prefer
`getByRole` / `getByLabel` over CSS selectors.
