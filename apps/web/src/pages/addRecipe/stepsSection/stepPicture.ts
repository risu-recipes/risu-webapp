/** What the step rows need to show and change step pictures; the editor owns the state. */
export interface StepPictureControls {
  /** The picture a step shows now: a picked one, else the stored one. */
  srcFor: (stepId: string) => string | null;
  pick: (stepId: string, file: File) => void;
  remove: (stepId: string) => void;
}
