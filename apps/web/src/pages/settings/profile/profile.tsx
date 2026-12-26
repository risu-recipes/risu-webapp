import type { FC, FormEvent } from "react";
import { Button, FieldError, Form, Input, Label, TextArea, TextField } from "@heroui/react";
import { maxBioLength, maxDisplayNameLength, shownName } from "@risu/shared/user";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { updateProfile } from "@/api/me";
import { LeaveDialog } from "@/components/dialogs/discardDialog/leaveDialog";
import { UsernameField } from "@/components/fields/usernameField/usernameField";
import { ActionFooter } from "@/components/layouts/actionFooter/actionFooter";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { useAuth } from "@/contexts/authContext";
import { useFormGuard } from "@/hooks/useFormGuard";
import { useToastAction } from "@/hooks/useToastAction";
import { useUsernameInput } from "@/hooks/useUsernameInput";
import { hasErrors } from "@/utils/validation";
import { AvatarEditor } from "./avatarEditor";
import { profilePatch, validateProfile } from "./profileForm";

const NO_ERRORS = { displayName: "", bio: "" };

/** `/settings/profile`: photo, display name, username and bio. */
export const Profile: FC = () => {
  const { t } = useTranslation(["settings", "common"]);
  const navigate = useNavigate();
  const { user, refresh } = useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [bio, setBio] = useState(user?.bio ?? "");
  const username = useUsernameInput({ own: user?.username });
  const [errors, setErrors] = useState(NO_ERRORS);
  const { isPending, run } = useToastAction();

  const patch = user && profilePatch(user, displayName, bio, username.value);
  const guard = useFormGuard(patch !== null);

  if (!user) return null;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const found = validateProfile(displayName, bio);
    setErrors({
      displayName: found.displayName && t(`profile.errors.${found.displayName}`, { max: maxDisplayNameLength }),
      bio: found.bio && t(`profile.errors.${found.bio}`, { max: maxBioLength }),
    });
    const usernameOk = username.validate();
    if (hasErrors({ ...found }) || !usernameOk) return;
    if (!patch) {
      navigate("/settings");
      return;
    }
    const save = async () => {
      await updateProfile(patch);
      await refresh();
    };
    if (await run(save, { success: t("profile.saved"), failure: t("profile.saveFailed") })) {
      guard.allowLeaving();
      navigate("/settings");
    }
  };

  return (
    <SubPage
      title={t("profile.title")}
      backTo="/settings"
      footer={(
        <ActionFooter>
          <Button variant="secondary" className="flex-1" onPress={() => navigate("/settings")}>
            {t("common:actions.cancel")}
          </Button>
          <Button type="submit" form="profile-form" variant="primary" className="flex-1" isPending={isPending}>
            {t("profile.save")}
          </Button>
        </ActionFooter>
      )}
    >
      <AvatarEditor image={user.image} name={shownName(user)} />
      <Form id="profile-form" className="flex flex-col gap-4" validationBehavior="aria" onSubmit={handleSubmit}>
        <TextField fullWidth value={displayName} onChange={setDisplayName} isInvalid={!!errors.displayName} autoComplete="nickname">
          <Label>{t("profile.displayName")}</Label>
          <Input />
          <FieldError>{errors.displayName}</FieldError>
        </TextField>
        <UsernameField input={username} description={t("profile.usernameHint", { url: `${window.location.host}/u/${username.username || user.username}` })} />
        {username.username !== user.username && <p className="hint">{t("profile.usernameChange")}</p>}
        <TextField fullWidth value={bio} onChange={setBio} isInvalid={!!errors.bio}>
          <Label>{t("profile.bio")}</Label>
          <TextArea rows={4} />
          <FieldError>{errors.bio}</FieldError>
        </TextField>
        <p className="hint">{t("profile.bioHint", { max: maxBioLength })}</p>
      </Form>
      <LeaveDialog guard={guard} />
    </SubPage>
  );
};
