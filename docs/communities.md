# Communities

A community is a group of Risu servers that see each other's public recipes in Discover. This page says what servers tell
each other and why. The settings are in [configuration.md](configuration.md#integrations). The feature is experimental:
the format may still change between versions.

## What it is, and what it is not

- **Only recipes travel**, with the name of who made them and their average stars. There are no accounts, profiles,
  households, plans, comments or ratings between servers.
- **The member is the server.** Its admin creates, joins and leaves communities, because the admin decides which servers
  to trust. A server can be in several, with up to 50 servers in each. All public recipes on it are shared, and everybody
  with an account on it sees the community's recipes. Visitors do not see them, even where the server shows its own
  recipes to visitors.
- **No server in the middle.** Every member knows the address of every other and asks it directly. When a server is gone,
  the others carry on.
- **Recipes are never passed on.** A server answers only with recipes of its own users, never with what it knows from
  another community.
- Every member has to be reachable by the others over https. Plain http and addresses on a local network work only with
  `communities.allow_insecure_targets`, which every member that is to call such an address has to turn on.

## Who is who

Every server makes an Ed25519 key pair the first time it needs one. The public key is its identity; the address can change,
the key cannot. A server that moves to another address joins again with a new invite, which replaces its old entry.

Every request between members is signed. The signature covers the method, the origin it is sent to, the path with its
query, the community, the time and a hash of the body. The origin is included so that a member cannot replay a request
it received against another member. A request older than five minutes is refused, as is one whose key is not in the
member list of the community it names.

Every answer to such a request is signed as well, over the signature of the request. A member list names an address for
each server, and nothing stops the admin of one community from listing a wrong address for a server that is also in
another. So an answer counts only when the server with that key gave it. When two communities name different addresses
for a server, each is tried.

## The member list

The admin server keeps the list and signs it. The list holds the community's id and name, a revision, the key of the
admin and every member with key, address, name and the day it joined.

The revision is the time of the change in seconds, or one more than the last revision if that is higher, so it also goes
up after an older backup was restored. A revision more than a day ahead of the clock is refused: every later one has to
be higher, and at some point none would be left. An admin server that signed such a list while its own clock was wrong
starts again from the right time.

- A server takes a new list only when its revision is higher than the one it has and the admin it knows has signed it. So
  there are never two admins, and an old list cannot bring a removed server back.
- The admin role passes on with a list that names the new admin and is signed by the old one. When the admin server
  leaves, the role goes to the member that joined first. The new admin has to answer, otherwise nothing changes. Until it
  has, the list cannot be changed, because some members would follow the change and others the new admin. If its answer
  gets lost, nobody knows whether it has the role. It is then asked again before the next change, and after an hour of
  silence the role stays where it was.
- Lists that passed the role on are kept and sent along with the current one. That way, a server that was offline in the
  meantime can follow from the admin it knew to the current one.
- A server that leaves tells the admin server, which sends the new list. If that message gets lost, the others notice the
  next time they ask it, at the latest at the hourly check: they drop its recipes, and the admin server takes it off the
  list. A server that only missed a list gives the same answer ("I do not know you there"), so it is first sent the lists
  and asked again. For the first hour after somebody joined, "I am not in this community" counts as "not yet".
- Every hour, and on startup, a server asks the admin server for the list, and everybody else if that does not answer.
  The admin server asks everybody, because after a restore from backup the others have the newer lists it signed.
  Changes wait for the first of these checks. If nobody answered then, it is repeated once before the first change.
- The admin server also tells the others when its own address changes, once it answers at the new one. It does not do
  this while another server with the same key answers at the old address, which is a copy of its data, say for a test.
- A removed server may still ask for the list, and so learns that it is no longer in it. Servers that never were in it
  get no answer.
- When the admin server disappears without leaving, sharing goes on, but nobody can be invited or removed any more. No
  other server takes over the role by itself: an admin that was only offline for a while would come back as a second one.

## Joining

1. The admin creates an invite. It works once and expires after 7 days; the server stores only its hash.
2. The admin of the other server pastes the link and sees the name and the members of the community.
3. On "Join" the new server sends the invite with its key, address and name. The admin server calls that address and
   checks that it answers with the same key, so nobody can join under somebody else's address, or without being
   reachable. A member that was at this address before is removed from the list: it is the same server, set up again
   without its data.
4. The admin server signs a list with the new member and sends it to everybody. If its answer to the new server gets
   lost, the new server asks for the list and finds itself in it.

## Recipes

Each server keeps a small list of the others' recipes: title, description, language, time, difficulty, category names,
ingredient names for the search, the creator's name and the stars. Discover reads this list, so it works while another
server is offline. After a week without an answer, a server's recipes are left out until it answers again.

- **Updates:** a server that changed a public recipe tells the others "something changed", at most once a minute. They ask
  for the overview, which is an id and a version per recipe, and fetch only the entries that are new or have a different
  version. What is missing from the overview is dropped. An hourly check catches anything a message missed. However often
  a server says "changed", it is asked at most once a minute.
- **Limits:** 10,000 recipes per server, 64 KB per entry and 32 MB for all entries of one server. Anything beyond that is
  left out, so no member can fill the others' disks.
- **The whole recipe** is asked for when somebody opens it, and is not kept.
- **Pictures** are asked for when somebody looks at them, and are never stored. The browser asks its own server, which
  passes the picture through, so another server never learns the address of a person. Only pictures of recipes in the list
  can be asked for, and size and content type are limited.
- **Saving** makes your own private copy with its pictures. It stays when the original is deleted or the server leaves.
  The meal plan, shopping list, collections and cooking history only work with recipes on your own server, so save a copy
  first.
- **Copies:** a public copy is left out of Discover while its original is in the list, so nothing shows twice. When a
  search or filter finds only the copy, because it was translated or renamed, the copy shows. A server learns where a
  copy came from only when it shares a community with the server of the original.
- **Categories** are matched by name, the default ones in every language. A category without a match shows its own name.
  No categories are ever created.

## Reports

Anyone signed in can report a recipe from another server. The report goes to the admins of the server that owns the recipe,
with the reason, the note and the name of the reporting server, but not of the person. That server's admins handle it like
any other report. While one is open, another from the same server about the same recipe is not added.

## Versions

Every answer names the version of the format (`protocol`, now 1). Fields a server does not know are ignored, so new ones can
be added without a new version. A server that needs another version shows "needs an update" instead of failing. Its recipes
are left out after a week, like those of a server that does not answer.
