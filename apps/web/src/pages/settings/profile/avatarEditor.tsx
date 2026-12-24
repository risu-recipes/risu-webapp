import type { FC } from "react";
import { Button } from "@heroui/react";
import { isOwnAvatarUrl } from "@risu/shared/image";
import { Camera, Trash2 } from "lucide-react";
import { useState } from "react";
import { FileTrigger } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { UserAvatar } from "@/components/badges/userAvatar/userAvatar";
import { AsyncButton } from "@/components/buttons/asyncButton/asyncButton";
import { useAvatar } from "./useAvatar";

interface AvatarEditorProps {
  image: string | null;
  name: string;
}

/** The avatar with the buttons to change or remove it. */
export const AvatarEditor: FC<AvatarEditorProps> = ({ image, name }) => {
  const { t } = useTranslation("settings");
  const { isPending, pick, remove } = useAvatar();
  const [isUploading, setIsUploading] = useState(false);
  const upload = async (file: File) => {
    setIsUploading(true);
    await pick(file);
    setIsUploading(false);
  };
  return (
    <div className="flex flex-col items-center gap-3">
      <UserAvatar image={image} name={name} size="lg" className="size-24 text-3xl" />
      <div className="flex gap-2">
        <FileTrigger
          acceptedFileTypes={["image/*"]}
          onSelect={(files) => {
            const file = files?.[0];
            if (file) void upload(file);
          }}
        >
          <Button variant="secondary" isPending={isUploading} isDisabled={isPending && !isUploading}>
            <Camera />
            {t("profile.changePhoto")}
          </Button>
        </FileTrigger>
        {isOwnAvatarUrl(image) && (
          <AsyncButton variant="ghost" isDisabled={isPending} onPress={remove}>
            <Trash2 />
            {t("profile.removePhoto")}
          </AsyncButton>
        )}
      </div>
    </div>
  );
};
