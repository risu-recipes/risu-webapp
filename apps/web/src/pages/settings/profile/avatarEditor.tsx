import type { FC } from "react";
import { Button } from "@heroui/react";
import { isOwnAvatarUrl } from "@risu/shared/image";
import { Camera, Trash2 } from "lucide-react";
import { FileTrigger } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { UserAvatar } from "../../../components/userAvatar/userAvatar";
import { useAvatar } from "./useAvatar";

interface AvatarEditorProps {
  image: string | null;
  name: string;
}

/** The avatar with the buttons to change or remove it. */
export const AvatarEditor: FC<AvatarEditorProps> = ({ image, name }) => {
  const { t } = useTranslation("settings");
  const { isPending, pick, remove } = useAvatar();
  return (
    <div className="flex flex-col items-center gap-3">
      <UserAvatar image={image} name={name} size="lg" className="size-24 text-3xl" />
      <div className="flex gap-2">
        <FileTrigger
          acceptedFileTypes={["image/*"]}
          onSelect={(files) => {
            const file = files?.[0];
            if (file) void pick(file);
          }}
        >
          <Button variant="secondary" isPending={isPending}>
            <Camera />
            {t("profile.changePhoto")}
          </Button>
        </FileTrigger>
        {isOwnAvatarUrl(image) && (
          <Button variant="ghost" isDisabled={isPending} onPress={() => void remove()}>
            <Trash2 />
            {t("profile.removePhoto")}
          </Button>
        )}
      </div>
    </div>
  );
};
