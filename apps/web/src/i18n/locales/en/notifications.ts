/** The notifications page and what to be notified about. */
const notifications = {
  title: "Notifications",
  unread_one: "{{count}} unread",
  unread_other: "{{count}} unread",
  markAllRead: "Mark all read",
  markRead: "Mark as read",
  delete: "Delete notification",
  showMore: "Show more",
  emailHint: "Email notifications can be turned on in the notification settings.",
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
    switchesDisabled: "Switches are disabled while email is off.",
    saveFailed: "Could not save this setting",
    channel: {
      inApp: "In the app",
      email: "By email",
    },
    kind: {
      public_request: "Requests to make a recipe public",
      household_invite: "Household invites",
      invite_accepted: "Invite accepted",
      report_new: "New reports",
      report_resolved: "Outcome of your reports",
      webhook_paused: "Paused webhooks",
    },
    kindText: {
      public_request: "When someone who saved your recipe asks you to make it public again",
      household_invite: "When someone invites you to a household",
      invite_accepted: "When someone you invited joins",
      report_new: "When someone reports a recipe, a collection or a person",
      report_resolved: "When an admin has dealt with a report you sent",
      webhook_paused: "When one of your webhooks switched itself off after failed deliveries",
    },
  },
};

export default notifications;
