import type { FC, FormEvent } from "react";
import { Card, Description, Form, InputGroup, Label, TextField } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { InviteeRow } from "./inviteeRow";
import { useInviteeSearch } from "./useInviteeSearch";

interface InviteByUsernameProps {
  isPending: boolean;
  /** Resolves true once the invite is sent */
  onInvite: (username: string) => Promise<boolean>;
}

/** Finds people by the start of their username or part of their name as you type, and invites one of them. */
export const InviteByUsername: FC<InviteByUsernameProps> = ({ isPending, onInvite }) => {
  const { t } = useTranslation("household");
  const [value, setValue] = useState("");
  const [inviting, setInviting] = useState<string>();
  const { state, results } = useInviteeSearch(value);
  const invitable = results.filter((invitee) => invitee.status === "invitable");

  const invite = async (username: string) => {
    setInviting(username);
    if (await onInvite(username)) setValue("");
    setInviting(undefined);
  };

  // Enter invites only when that is the one person who can be invited
  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (state === "found" && invitable.length === 1) void invite(invitable[0].username);
  };

  const hint = state === "empty" ? t("invite.nobodyFound") : state === "failed" ? t("invite.searchFailed") : t("invite.usernameHint");

  return (
    <Form className="flex flex-col gap-2" validationBehavior="aria" onSubmit={handleSubmit}>
      <TextField fullWidth value={value} onChange={setValue} autoComplete="off">
        <Label>{t("invite.byUsername")}</Label>
        <InputGroup fullWidth>
          <InputGroup.Prefix>@</InputGroup.Prefix>
          <InputGroup.Input placeholder={t("invite.usernamePlaceholder")} autoCapitalize="none" spellCheck={false} />
        </InputGroup>
        <Description aria-live="polite">{hint}</Description>
      </TextField>
      {state !== "idle" && state !== "empty" && results.length > 0 && (
        <Card className="list-card" aria-busy={state === "searching"}>
          <ul aria-label={t("invite.results")}>
            {results.map((invitee) => (
              <InviteeRow key={invitee.userId} invitee={invitee} isPending={inviting === invitee.username} isDisabled={isPending} onInvite={() => void invite(invitee.username)} />
            ))}
          </ul>
        </Card>
      )}
    </Form>
  );
};
