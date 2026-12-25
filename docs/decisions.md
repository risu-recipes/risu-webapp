# Decisions

What was decided on purpose, so that nobody raises it again as a bug. Most entries come from a review of the whole app in
December 2026; its fixed findings are in the pull requests. A decision can change: then change it here too.

## Accounts and security

- **The lockout after 10 wrong passwords stays per email address,** although someone who knows an address can keep it locked.
  The owner gets out with a password reset link. Counting per client address would make guessing from many addresses easier
  (see "Lockout and sign-up notes" in [configuration.md](configuration.md)).
- **Sign-up shows whether an email has an account.** Hiding it needs email verification, and so SMTP, which is optional.
  Tries are limited per address of the visitor.
- **API keys stay valid after a password reset.** Other platforms do the same; the owner can revoke each key in the settings.
- **Logging out everywhere leaves the calendar feed and the webhooks of the own account,** and the text at the button says
  so. When an admin logs somebody out everywhere, the calendar feed ends too.
- **API keys cannot change the instance settings,** as they cannot make invites or change roles: one could open the
  registration with them.
- **No upper limits per person** for recipes, collections or shopping items. Add them if a server is to be open for anybody
  to register. Visitors have a limit of requests, as public content needs no account.
- **No second step after a sign-in through a provider (OIDC).** The provider usually asks for one itself.
- **API keys and households are modules of our own, not Better Auth plugins.** The key plugin has another permission model
  than our fixed scopes per area; the organization plugin adds many tables, and its invites work by email only.

## App

- **No service worker, and so no offline mode.** Without offline reading it adds nothing, and an old app after an update or a
  cached answer of the server would be worse than none.
- **TheMealDB is asked only for foods of the food list,** never for what somebody typed. The server keeps no copies of its
  pictures, because its terms do not allow collecting them.
- **Every open tab keeps a connection for live updates.** Without HTTPS a browser allows six per server, so the seventh tab
  does not load. HTTP/2 has no such limit (see the README on the reverse proxy).
- **Pictures are uploaded, never linked.** A picture on another site tells that site who looks at the recipe, and gets around
  the permission check.
- **Reports stay open when the owner makes the content private.** Otherwise hiding it for a moment would shake them off.
- **Settings and admin rows are list box options, not real links, for screen readers,** and so the keyboard moves through them
  as through a list. No stock HeroUI component gives real links with the same look.
- **Tap targets may be smaller than 44 px.**
- **A group of the shopping list links to its recipe even when that is gone or private by now.** The recipe page then says so.
- **Deleting a recipe does not say who saved it.**
- **The own rating and the community rating of a recipe stay two things.** The first is the owner's note on their recipe, the
  second is what others think of it.

## Communities

- **Between servers only recipes travel,** no accounts, follows, comments or ratings. Everything more would need each server to
  trust the others with people. ActivityPub was looked at and left out for the same reason.
- **The admin role is never taken over by itself.** A server that was only offline would come back as a second admin.
- **Pictures of other servers are not kept,** only passed on. This costs a request per picture and saves the space, and nothing
  stays when a recipe is taken back.
- **Recipes of other servers are for people with an account,** also where visitors see public content: the others agreed to share
  with this server, not with the internet.
- **What is planned, bought or collected is always a recipe of the own server.** Otherwise a plan would depend on another
  server being there.
- **A server without contact for a week disappears from Discover,** as a list of recipes nobody can open helps no one.

## Code

- **No plugin system.** The REST API, webhooks and the MCP server are the ways to extend the app.
- **A new API route is listed by hand in a few places** (the router, the access list for API keys, the OpenAPI registry and
  `docs/api.md`). Tests fail when the registry or the reach of API keys no longer fits the router, so there is no generator.
- **There are two readers for the JSON of a recipe:** pasting into the editor is strict and says what is wrong, importing a
  file is lenient and goes on. Both are tested with the same examples (`testRecipeJson.ts` in `packages/shared`).
- **`noUncheckedIndexedAccess` stays off.** It would need over a thousand edits, and a review found no bug it would have caught.
- **The main JavaScript file stays large:** the sign-in library is needed from the first screen on.
- **Old page tests that mostly test their own mocks are rewritten only when their page changes anyway.** New ones use
  `renderWithProviders` (see [coding-guidelines.md](coding-guidelines.md)).
