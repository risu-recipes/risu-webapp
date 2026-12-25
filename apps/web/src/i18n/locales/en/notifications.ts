/** The notifications page and what to be notified about. */
const notifications = {
  title: "Notifications",
  unread_one: "{{count}} unread",
  unread_other: "{{count}} unread",
  markAllRead: "Mark all read",
  markRead: "Mark as read",
  markReadUnread: "Unread. Mark as read",
  delete: "Delete notification",
  showMore: "Show more",
  actionFailed: "That did not work. Please try again.",
  madePublic: "{{title}} is public again",
  joined: "You joined {{household}}",
  inviteGone: "This invite is no longer valid.",
  empty: {
    title: "No notifications",
    text: "When something needs your attention, it shows up here.",
  },
  actions: {
    makePublic: "Make public",
    dismiss: "Dismiss",
    accept: "Accept",
    decline: "Decline",
    openReports: "Open reports",
    openWebhooks: "Open webhooks",
    openDiscover: "Show in Discover",
  },
  text: {
    public_request: "<b>{{name}}</b> asks you to make <recipe>{{title}}</recipe> public again",
    household_invite: "<b>{{name}}</b> invited you to the household <b>{{household}}</b>",
    invite_accepted: {
      instance: "<b>{{name}}</b> signed up with your invite",
      household: "<b>{{name}}</b> joined your household <b>{{household}}</b>",
    },
    report_new: "New report about <b>{{title}}</b>: {{reason}}",
    report_resolved: {
      dismissed: "We looked at your report about <b>{{title}}</b> and found nothing to act on.",
      resolved: "Thanks, your report about <b>{{title}}</b> was handled.",
      made_private: "Thanks, <b>{{title}}</b> was made private after your report.",
      owner_suspended: "Thanks, we acted on your report about <b>{{title}}</b>.",
      target_gone: "<b>{{title}}</b> was deleted, so your report is closed.",
    },
    webhook_paused: "Your webhook to <b>{{host}}</b> was paused after too many failed deliveries in a row. Check the address, then switch it on again.",
    community_joined_one: "This server joined <b>{{community}}</b>. Your public recipes are now visible on {{count}} other server too.",
    community_joined_other: "This server joined <b>{{community}}</b>. Your public recipes are now visible on {{count}} other servers too.",
  },
  reasons: {
    spam: "Spam",
    offensive: "Offensive",
    copyright: "Copyright",
    other: "Other",
  },
  settings: {
    title: "Notification settings",
    noEmailTitle: "Email is not set up on this server",
    noEmailText: "Ask an admin to add an SMTP server. Until then you only get notifications in the app.",
    /** Email is set up, but this account's address is not confirmed; <account> links to the account settings */
    unconfirmedTitle: "Confirm your email address first",
    unconfirmedText: "Emails only go to an address you confirmed. Open the link we sent you, or send it again in your <account>account settings</account>.",
    /** The one switch for every email */
    emails: "Emails",
    events: "Events",
    saveFailed: "Could not save this setting",
    /** Headers above the two columns of switches */
    column: {
      inApp: "App",
      email: "Email",
    },
    /** What screen readers call each switch */
    switchLabel: {
      inApp: "{{kind}} in the app",
      email: "{{kind}} by email",
    },
    kind: {
      public_request: "Requests to go public",
      household_invite: "Household invites",
      invite_accepted: "Invite accepted",
      report_new: "New reports",
      report_resolved: "Outcome of your reports",
      webhook_paused: "Paused webhooks",
      community_joined: "New communities",
    },
    /** Only where the title alone is unclear */
    kindText: {
      public_request: "For recipes others saved",
    },
  },
};

export default notifications;
