import type { FC, PropsWithChildren } from "react";
import { Alert } from "@heroui/react";

interface AuthNoticeProps {
  status?: "danger" | "warning" | "default";
  /** Short bold heading above the text */
  title?: string;
}

/** A message in the auth forms: an error that appeared, or a note about the instance. Errors are announced. */
export const AuthNotice: FC<PropsWithChildren<AuthNoticeProps>> = ({ status = "default", title, children }) => (
  <Alert status={status} role={status === "danger" ? "alert" : "status"}>
    <Alert.Indicator />
    <Alert.Content>
      {title && <Alert.Title>{title}</Alert.Title>}
      <Alert.Description>{children}</Alert.Description>
    </Alert.Content>
  </Alert>
);
