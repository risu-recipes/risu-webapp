import { branding } from "@risu/shared/branding";

/** Share links: the sheet of a recipe, the list in the settings and the public page. */
const sharing = {
  sheet: {
    title: "Share link",
    text: "Anyone with the link can read this recipe without an account. You can revoke the link at any time.",
    expires: "Link works for",
    neverExpires: "Until I revoke it",
    lifetime_one: "{{count}} day",
    lifetime_other: "{{count}} days",
    create: "Create link",
    createFailed: "Could not create the link",
    limitReached: "This recipe already has {{count}} working links. Revoke one to create a new one.",
    createdTitle: "Your new link",
    createdHint: "You can copy it again later from the links below or in Settings › Shared links.",
    existing: "Links of this recipe",
    none: "No links yet.",
    loadFailed: "Could not load the links.",
  },
  link: {
    copy: "Copy",
    copyLink: "Copy link",
    copyNamed: "Copy the link of {{title}}",
    copied: "Link copied",
    copyFailed: "Could not copy the link",
    created: "Created {{date}}",
    never: "no expiry",
    expires: "expires {{date}}",
    expired: "expired {{date}}",
    revoke: "Revoke",
    revokeNamed: "Revoke the link of {{title}}",
    revokeTitle: "Revoke this link?",
    revokeTitleNamed: "Revoke the link of {{title}}?",
    revokeText: "Anyone you sent it to can no longer open the recipe with it. You cannot bring the link back, but you can make a new one.",
    revoked: "Link revoked",
    revokeFailed: "Could not revoke the link",
  },
  list: {
    title: "Shared links",
    text: "Anyone with a link can open the recipe without an account.",
    empty: "You have not shared a recipe with a link yet. Open a recipe, tap the menu and choose Share link.",
  },
  gone: {
    title: "This link no longer works",
    text: "It may have been revoked or it has expired. Ask the person who sent it for a new link.",
    open: `Open ${branding.name}`,
  },
  shared: {
    by: "Shared by {{name}}",
  },
};

export default sharing;
