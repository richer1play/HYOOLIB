// 집중 타이머 (뽀모도로): 집중 25분 → 휴식 5분 → 집중 25분 …
// 탭이 백그라운드에 가도 정확하도록 "끝나는 시각"을 기준으로 계산한다.

export type TimerMode = "focus" | "break";

export const DURATION: Record<TimerMode, number> = {
  focus: 25 * 60,
  break: 5 * 60,
};

export class FocusTimer {
  mode: TimerMode = "focus";
  running = false;
  private endsAt = 0;
  private remainingWhenPaused = DURATION.focus;
  onFinish: (finished: TimerMode) => void = () => {};

  remaining(): number {
    if (!this.running) return this.remainingWhenPaused;
    return Math.max(0, Math.ceil((this.endsAt - Date.now()) / 1000));
  }

  start() {
    if (this.running) return;
    this.endsAt = Date.now() + this.remainingWhenPaused * 1000;
    this.running = true;
  }

  pause() {
    if (!this.running) return;
    this.remainingWhenPaused = this.remaining();
    this.running = false;
  }

  toggle() {
    if (this.running) this.pause();
    else this.start();
  }

  setMode(mode: TimerMode) {
    this.mode = mode;
    this.running = false;
    this.remainingWhenPaused = DURATION[mode];
  }

  reset() {
    this.setMode(this.mode);
  }

  /** 매 프레임 호출. 시간이 다 되면 다음 단계로 넘어가 바로 시작 */
  tick() {
    if (this.running && this.remaining() === 0) {
      const finished = this.mode;
      this.setMode(finished === "focus" ? "break" : "focus");
      this.start();
      this.onFinish(finished);
    }
  }
}

export function mmss(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
