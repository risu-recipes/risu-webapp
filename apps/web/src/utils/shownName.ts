/** What a person is called on screen: the display name when they set one, else the account name */
export function shownName(user: { displayName: string | null; name: string; email: string }): string {
  return user.displayName?.trim() || user.name.trim() || user.email;
}
