let context: AudioContext | null = null;

const audioContextClass = (): typeof AudioContext | undefined =>
  typeof window === "undefined" ? undefined : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);

/**
 * Browsers let a page play sound only after a tap or a key press, so the first one in cooking mode makes the audio
 * context ready. After a reload, a timer can only ring aloud once the person has touched the page again.
 */
export function unlockAlarm() {
  const AudioContextClass = audioContextClass();
  if (!AudioContextClass) return;
  if (!context || context.state === "closed") context = new AudioContextClass();
  // Not only "suspended": on an iPhone a call or the locked screen leaves it "interrupted"
  if (context.state !== "running") void context.resume().catch(() => {});
}

const BEEPS = [0, 0.2, 0.4];
const BEEP_LENGTH = 0.12;

/** One burst of the alarm: three short beeps, and a buzz where the phone can vibrate. Called again and again while a timer rings. */
export function playAlarm() {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate([150, 50, 150, 50, 150]);
  if (!context || context.state !== "running") return;
  const start = context.currentTime;
  for (const offset of BEEPS) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = 880;
    // A short ramp in and out, so the beep does not click
    gain.gain.setValueAtTime(0.0001, start + offset);
    gain.gain.exponentialRampToValueAtTime(0.4, start + offset + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + BEEP_LENGTH);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start + offset);
    oscillator.stop(start + offset + BEEP_LENGTH + 0.02);
  }
}
