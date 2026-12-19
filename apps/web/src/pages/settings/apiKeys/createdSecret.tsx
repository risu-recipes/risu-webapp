import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { Check } from "lucide-react";
import { useEffect, useRef } from "react";
import { CopyField } from "../../../components/copyField/copyField";

interface CreatedSecretProps {
  title: string;
  /** The warning that the secret is not shown again */
  warning: string;
  secret: string;
  messages: { copy: string; copied: string; copyFailed: string; close: string };
  onDismiss: () => void;
}

/** A secret that was just made (API key, webhook secret) with a copy button; it is not shown again. */
export const CreatedSecret: FC<CreatedSecretProps> = ({ title, warning, secret, messages, onDismiss }) => {
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The form that made it can sit far below; moving focus here scrolls the one-time secret into view
  useEffect(() => headingRef.current?.focus(), [secret]);
  return (
    <Card className="success-card gap-3" role="region" aria-label={title}>
      <h2 ref={headingRef} tabIndex={-1} className="section-title flex items-center gap-2">
        <Check className="text-success size-5" aria-hidden />
        {title}
      </h2>
      <p className="text-danger text-sm">{warning}</p>
      <CopyField value={secret} label={title} copyLabel={messages.copy} messages={{ success: messages.copied, failure: messages.copyFailed }} />
      <Button variant="ghost" onPress={onDismiss}>
        {messages.close}
      </Button>
    </Card>
  );
};
