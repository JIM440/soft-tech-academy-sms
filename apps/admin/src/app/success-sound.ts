let successAudio: HTMLAudioElement | null = null;

export function playSuccessSound() {
  if (typeof window === "undefined") return;
  try {
    successAudio ??= new Audio("/sounds/task-success.wav");
    successAudio.currentTime = 0;
    successAudio.volume = 0.35;
    void successAudio.play().catch(() => undefined);
  } catch {
    // Sound is optional when the browser blocks playback or audio is unavailable.
  }
}
