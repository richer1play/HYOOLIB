// 화면 꺼짐 방지 (Screen Wake Lock): 열람실에 있는 동안 휴대폰 화면이 저절로 꺼지지 않게.
// 다른 앱에 갔다 오면 브라우저가 풀어 버리므로 돌아올 때 다시 잡는다. 메뉴에서 끌 수 있다(이 브라우저에 기억).
// 지원: 안드로이드 크롬·삼성 인터넷, iOS 사파리 16.4 이상, 데스크톱 크롬·엣지.

const KEY = "hyu.awake.v1";

export class ScreenAwake {
  readonly supported = typeof navigator !== "undefined" && "wakeLock" in navigator;
  on = true;
  private lock: WakeLockSentinel | null = null;
  private asking = false; // 돌아올 때·터치할 때 겹쳐 부르면 잠금을 두 번 잡지 않게
  private started = false;

  constructor() {
    try {
      this.on = localStorage.getItem(KEY) !== "off";
    } catch {
      /* 저장 불가: 켜 둠 */
    }
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") void this.acquire();
    });
    // 사파리는 누르는 동작이 있어야 다시 잡히는 경우가 있어, 풀려 있으면 다음 터치 때도 시도
    addEventListener("pointerdown", () => !this.lock && void this.acquire(), { passive: true });
  }

  get active() {
    return !!this.lock;
  }

  /** 열람실에 들어갈 때 (버튼을 누른 순간) 부른다 */
  start() {
    this.started = true;
    void this.acquire();
  }

  async acquire() {
    if (!this.started || !this.on || !this.supported || this.lock || this.asking || document.visibilityState !== "visible") return;
    this.asking = true;
    try {
      const l = await navigator.wakeLock.request("screen");
      if (!this.on) {
        void l.release().catch(() => {}); // 기다리는 사이 메뉴에서 껐다
        return;
      }
      this.lock = l;
      l.addEventListener("release", () => {
        if (this.lock === l) this.lock = null;
      });
    } catch {
      /* 배터리 절약 모드 등으로 거절됨 */
    } finally {
      this.asking = false;
    }
  }

  async set(on: boolean) {
    this.on = on;
    try {
      localStorage.setItem(KEY, on ? "on" : "off");
    } catch {
      /* 저장 불가 */
    }
    if (on) await this.acquire();
    else {
      const l = this.lock;
      this.lock = null;
      await l?.release().catch(() => {});
    }
  }
}
