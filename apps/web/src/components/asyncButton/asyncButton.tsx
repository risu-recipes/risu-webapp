import type { ComponentProps, FC } from "react";
import { Button } from "@heroui/react";
import { useState } from "react";

interface AsyncButtonProps extends Omit<ComponentProps<typeof Button>, "onPress" | "isPending"> {
  /** The spinner shows until it resolves */
  onPress: () => Promise<unknown>;
}

/**
 * A button that shows its own spinner while what it started runs. For buttons that share one pending state with
 * others (`isDisabled={isPending}`), so the spinner is on the one that was pressed and the others are only disabled.
 */
export const AsyncButton: FC<AsyncButtonProps> = ({ onPress, isDisabled, ...rest }) => {
  const [isRunning, setIsRunning] = useState(false);
  const press = async () => {
    setIsRunning(true);
    try {
      await onPress();
    } finally {
      setIsRunning(false);
    }
  };
  return <Button {...rest} isPending={isRunning} isDisabled={isDisabled && !isRunning} onPress={() => void press()} />;
};
