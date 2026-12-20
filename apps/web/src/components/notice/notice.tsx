import type { FC, PropsWithChildren } from "react";
import { Alert } from "@heroui/react";

interface NoticeProps {
  status?: "danger" | "warning" | "success" | "default";
  /** Short bold heading above the text */
  title?: string;
}

/** A message inside a page, form or sheet: an error that appeared, a warning, a success or a plain note. Errors are announced. */
export const Notice: FC<PropsWithChildren<NoticeProps>> = ({ status = "default", title, children }) => (
  <Alert status={status} role={status === "danger" ? "alert" : "status"}>
    <Alert.Indicator />
    <Alert.Content>
      {title && <Alert.Title>{title}</Alert.Title>}
      <Alert.Description>{children}</Alert.Description>
    </Alert.Content>
  </Alert>
);
