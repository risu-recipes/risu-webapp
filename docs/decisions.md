# Decisions

These choices were made on purpose. Each one comes with its reason. If one changes, update it here too.

## Accounts and security

- **The lockout after 10 wrong passwords stays per email address,** even though someone who knows an address can keep it
  locked. The owner gets out with a password reset link. Counting per client address would make guessing from many
  addresses easier (see "Lockout and sign-up notes" in [configuration.md](configuration.md)).
- **Sign-up shows whether an email has an account.** Hiding it needs email verification, and so SMTP, which is optional.
  Attempts are limited per visitor IP address.
- **API keys stay valid after a password reset.** Other platforms do the same; the owner can revoke each key in the settings.
- **Logging out everywhere keeps your calendar feed and webhooks,** and the text next to the button says so. When an
  admin logs somebody out everywhere, the calendar feed ends too.
- **API keys cannot change the instance settings.** They cannot make invites or change roles either, and a key with
  access to the settings could open registration.
- **No upper limits per person** for recipes, collections or shopping items. Add them if anybody is to be able to
  register on a server. Visitors have a request limit, as public content needs no account.
- **No second step after a sign-in through a provider (OIDC).** The provider usually asks for one itself.
- **API keys and households are modules of our own, not Better Auth plugins.** The key plugin has a different permission
  model from our fixed scopes per area. The organization plugin adds many tables, and its invites work by email only.

## App

- **No service worker, and so no offline mode.** Without offline reading it adds nothing, and serving an old app after
  an update, or a cached server response, would be worse than not having one.
- **TheMealDB is only queried for foods in the food list,** never for text somebody typed. The server keeps no copies of
  its pictures, because its terms do not allow collecting them. The same goes for the pictures of its recipes.
- **A food contains what the usual product is made of,** not what one kind of it might. Filled pasta and stock can be
  bought with or without meat, so they suit vegetarians. The app does not remind anybody to read the packaging.
- **An ingredient nobody knows suits everyone,** whatever the diet or allergy. Most recipes have one, and it is rarely
  the problem; leaving them all out would leave the meal plan empty.
- **"Gluten-free", "vegan" and the like in an ingredient's name are taken at their word.**
- **Diets and allergies belong to an account.** There are none for people without one, and no choice of who eats a meal:
  the whole household always counts. Whoever cooks for a guest adds it to their own.
- **Every open tab keeps a connection for live updates.** Without HTTPS a browser allows six per server, so the seventh
  tab does not load. HTTP/2 has no such limit (see the reverse proxy section in [self-hosting.md](self-hosting.md)).
- **AI is off until an admin adds a key,** and everything works without it: people can then use their own AI chat with
  instructions to copy. Risu brings no key and sends nothing to a provider before.
- **No SDKs of the AI providers.** Each is a small adapter over plain HTTP (`apps/api/src/lib/ai/providers`), so one
  guarded connection carries all of them, and a fourth provider or a local server needs no new dependency.
- **The AI limit counts requests, not tokens or money.** A message or an import is one request, however many photos it
  has. Failed ones do not count; an answer without a recipe and a cancelled request do, as the provider was asked.
- **The AI chat is kept only on the device,** with one chat at a time. It holds private questions and recipes, and a
  history on the server would be one more thing to protect, back up and delete.
- **The AI chooses planned meals from a list of at most 250 recipes.** What the wishes name comes first, then a random
  choice in which every recipe has the same chance, saved or from Discover. More would cost more and take longer. It
  names up to three recipes per meal, so swapping one needs no further request.
- **Only an overloaded AI provider is asked again,** at most twice. After a reached limit another try would only use up
  more of it, which hurts most on a free account.
- **The AI chat uses the MCP tools, but not over MCP.** It calls the same tools directly and offers only those in
  `chatTools.ts`, so a new tool never reaches the chat by itself. Reading happens at once. A change is only suggested, and
  the person agrees to what the server says it does, not to the words of the AI: a text in a recipe or on a shared list
  could talk the AI into something.
- **AI texts go into the normal checks.** Nothing an AI answers is saved without the person seeing it first.
- **Pictures are uploaded, never linked.** A picture on another site tells that site who looks at the recipe, and it
  bypasses the permission check.
- **Reports stay open when the owner makes the content private.** Otherwise hiding it briefly would get rid of them.
- **Settings and admin rows are list box options, not real links.** Screen readers and the keyboard treat them as a
  list. No stock HeroUI component gives real links with the same look.
- **Tap targets may be smaller than 44 px.**
- **A recipe group on the shopping list still links to its recipe after it was deleted or made private.** The recipe
  page then says so.
- **Deleting a recipe does not say who saved it.**
- **The owner's rating and the community rating of a recipe stay separate.** The first is the owner's note on their
  recipe, the second is what others think of it.

## Demo mode

- **It is a server setting, not a user role.** A role would touch permissions, the admin pages and sign-in for every
  self-hoster. One guard before all routes also covers routes added later.
- **A refused change is answered with `409`,** not `403`: the web app takes a `401` or `403` as a sign that the session
  may have ended.
- **The demo account has no password lockout.** Its login is public, so anyone could lock out everyone else. The limit
  per visitor address stays.
- **The list of signed-in devices holds only the visitor's own session.** Everybody shares one account, so the full list
  would show other visitors' tokens and addresses.
- **The admin area is left out.** Reading alone is enough to download backups and logs, should the public login ever
  belong to an admin.

## Communities

- **Only recipes travel between servers,** not accounts, follows, comments or ratings. Anything more would require each
  server to trust the others with people. ActivityPub was considered and rejected for the same reason.
- **The admin role is never taken over automatically.** A server that was only offline would come back as a second
  admin.
- **Pictures of other servers are not kept,** only passed on. This costs a request per picture but saves space, and
  nothing is left behind when a recipe is withdrawn.
- **Recipes from other servers are only for people with an account,** even where visitors can see public content. The
  other servers agreed to share with this server, not with the internet.
- **A plan keeps a whole copy of a recipe from elsewhere.** Otherwise it would depend on another server being online or a
  source staying set up. The copy belongs to the plan: putting it among somebody's recipes would fill their list with
  things they never chose. Collections still take only recipes on your own server.
- **With Discover on, a rule gives every recipe the same chance.** Whoever switches it on wants new ideas, so saved
  recipes get no share of their own, even where a source has hundreds.
- **A server that has been out of contact for a week disappears from Discover.** A list of recipes nobody can open helps
  no one.

## Recipe sources

- **No source is set up at first.** The admin enters a key of their own, because the terms of TheMealDB are between them
  and TheMealDB.
- **The whole list is read once a day** instead of asking the source for every search. Search and filters work as for
  other recipes, and nothing typed leaves the server.
- **There is one format for other websites,** not one adapter per recipe API. A small script can turn any list into it.
- **What a source does not tell is not guessed.** Recipes without a time never match a time filter.

## Code

- **No plugin system.** The REST API, webhooks and the MCP server are the ways to extend the app.
- **A new API route is listed by hand in a few places** (the router, the access list for API keys, the OpenAPI registry
  and `docs/api.md`). Tests fail when the registry or the API key access no longer matches the router, so there is no
  generator.
- **There are two readers for the JSON of a recipe:** pasting into the editor is strict and says what is wrong, while
  importing a file is lenient and carries on. Both are tested with the same examples (`testRecipeJson.ts` in
  `packages/shared`).
- **`noUncheckedIndexedAccess` stays off.** It would need over a thousand edits, and a review found no bug it would have caught.
- **The main JavaScript file stays large,** because the sign-in library is needed from the first screen.
- **Old page tests that mostly test their own mocks are rewritten only when their page changes anyway.** New ones use
  `renderWithProviders` (see [coding-guidelines.md](coding-guidelines.md)).
