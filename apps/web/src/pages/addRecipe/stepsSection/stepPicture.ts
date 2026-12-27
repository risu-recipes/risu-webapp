/** The editor owns the state */
export interface StepPictureControls {
  /** The picked picture, else the stored one */
  srcFor: (stepId: string) => string | null;
  pick: (stepId: string, file: File) => void;
  remove: (stepId: string) => void;
}
