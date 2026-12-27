import type { PicturePosition } from "@risu/shared/image";
import type { ComponentProps, FC, PropsWithChildren } from "react";
import { useEffect, useRef, useState } from "react";
import { useFocusAfter } from "@/hooks/useFocusAfter";
import { PictureButtons } from "./pictureButtons";
import { PicturePositioner } from "./picturePositioner";

interface PictureFieldProps extends Pick<ComponentProps<typeof PictureButtons>, "isPending" | "onPick" | "onRemove"> {
  texts: ComponentProps<typeof PictureButtons>["texts"] & { label: string };
  src: string | null;
  position: PicturePosition;
  shapes: { frame: string; preview: string };
  onAdjust: (position: PicturePosition) => void;
}

/** Must be among the form's sections, which are dimmed while adjusting */
export const PictureField: FC<PropsWithChildren<PictureFieldProps>> = ({ texts, src, position, shapes, isPending, onPick, onRemove, onAdjust, children }) => {
  const [isAdjusting, setIsAdjusting] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const adjustRef = useRef<HTMLButtonElement>(null);
  const focusAdjust = useFocusAfter(() => adjustRef.current?.focus({ preventScroll: true }));
  const close = () => {
    setIsAdjusting(false);
    focusAdjust();
  };

  // Saving the form ends adjusting too: what blocks saving must not be dimmed
  useEffect(() => {
    const form = isAdjusting ? sectionRef.current?.closest("form") : null;
    if (!form) return;
    const stop = () => setIsAdjusting(false);
    form.addEventListener("submit", stop);
    return () => form.removeEventListener("submit", stop);
  }, [isAdjusting]);

  if (isAdjusting && src) {
    return (
      <section ref={sectionRef} className="picture-adjust" aria-label={texts.label}>
        <PicturePositioner src={src} position={position} shapes={shapes} onChange={onAdjust} onClose={close} />
      </section>
    );
  }
  return (
    <section className="relative" aria-label={texts.label}>
      {children}
      <PictureButtons
        hasPicture={src !== null}
        isPending={isPending}
        texts={texts}
        onPick={onPick}
        onRemove={onRemove}
        onAdjust={() => setIsAdjusting(true)}
        adjustRef={adjustRef}
      />
    </section>
  );
};
