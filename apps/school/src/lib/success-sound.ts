let successAudio: HTMLAudioElement | null = null;

export function playSuccessSound() {
  if (typeof window === "undefined") return;
  try {
    const audio = getSuccessAudio();
    audio.currentTime = 0;
    void audio.play().catch(() => undefined);
  } catch {
    // Sound is optional when the browser blocks playback or audio is unavailable.
  }
}

export function playSuccessSoundBeforeNavigation() {
  if (typeof window === "undefined") return Promise.resolve();
  try {
    const audio = getSuccessAudio();
    audio.currentTime = 0;
    return new Promise<void>((resolve) => {
      let timer = 0;
      const finish = () => {
        window.clearTimeout(timer);
        audio.removeEventListener("ended", finish);
        resolve();
      };
      timer = window.setTimeout(finish, 900);
      audio.addEventListener("ended", finish, { once: true });
      void audio.play().catch(finish);
    });
  } catch {
    return Promise.resolve();
  }
}

function getSuccessAudio() {
  successAudio ??= new Audio("/sounds/task-success.wav");
  successAudio.volume = 0.35;
  return successAudio;
}
