// 열람실 서버 연결. 끊기면 다시 붙고, 꽉 찬 열람실이면 다음 열람실로 간다.
// 서버가 없으면(개발 서버 등) 조용히 "혼자 보는 중" 으로 남는다.

import { MAX_ROOMS, type ClientMsg, type ServerMsg } from "../shared/protocol";

export type NetState = "connecting" | "online" | "offline";

const PING_MS = 30_000;
const PROBE_MS = 10_000; // ping 을 보내고 이 안에 아무 답이 없으면 끊긴 연결로 보고 다시 붙는다
const CONNECT_TIMEOUT_MS = 8_000;
const MAX_BACKOFF_MS = 30_000;

export class Net {
  room = 1;
  state: NetState = "connecting";
  myId: string | null = null;
  onMessage: (m: ServerMsg) => void = () => {};
  onState: (s: NetState) => void = () => {};

  private ws: WebSocket | null = null;
  private failures = 0;
  private pingTimer = 0;
  private retryTimer = 0;
  private probeTimer = 0;
  private lastHeard = 0; // 서버에서 마지막으로 무엇이든(pong 포함) 받은 시각
  private key: string | null = null; // 지금(바로 전) 연결의 열쇠: 다시 붙을 때 보내 예전 연결을 정리하게

  /** hello: 연결될 때마다 처음 보낼 인사 (이름·모습) */
  constructor(private hello: () => ClientMsg) {
    // 휴대폰에서 다른 앱·잠금 화면에 갔다 오면, 연결이 끊겼는데도 "연결됨"으로 남아 있을 수 있다
    // (아무도 안 보이고 내 움직임도 안 전해짐). 돌아오면 바로 확인하고, 끊겼으면 다시 붙는다.
    const wake = () => {
      if (this.state === "offline") this.connect(this.room);
      else this.probe();
    };
    document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && wake());
    addEventListener("online", wake); // 와이파이·데이터가 다시 잡혔을 때
  }

  connect(room = this.room) {
    clearTimeout(this.retryTimer);
    this.ws?.close();
    this.room = room;
    this.setState(this.state === "online" ? "connecting" : this.state);
    const proto = location.protocol === "https:" ? "wss" : "ws";
    let ws: WebSocket;
    try {
      ws = new WebSocket(`${proto}://${location.host}/ws?room=${room}`);
    } catch {
      this.scheduleRetry();
      return;
    }
    this.ws = ws;
    let movingOn = false;
    // 응답 없이 매달려 있는 연결은 8초 뒤 포기하고 다시 시도 (혼자 보는 중으로 표시)
    const giveUp = window.setTimeout(() => {
      if (this.ws === ws && this.myId === null) ws.close();
    }, CONNECT_TIMEOUT_MS);

    ws.onopen = () => {
      const hi = this.hello();
      ws.send(JSON.stringify(hi.t === "hello" && this.key ? { ...hi, was: this.key } : hi));
    };
    ws.onmessage = (e) => {
      if (this.ws !== ws) return; // 버린 연결에 늦게 온 것은 무시 (내 모습이 둘로 보이지 않게)
      this.lastHeard = Date.now();
      if (e.data === "pong") return;
      let m: ServerMsg;
      try {
        m = JSON.parse(e.data as string) as ServerMsg;
      } catch {
        return;
      }
      if (m.t === "full") {
        movingOn = true;
        if (room < MAX_ROOMS) this.connect(room + 1);
        else {
          // 모든 열람실이 꽉 참: 혼자 보는 중으로 두고 잠시 뒤 처음부터 다시
          movingOn = false;
          this.room = 1;
          ws.close();
        }
        return;
      }
      if (m.t === "welcome") {
        clearTimeout(giveUp);
        this.myId = m.id;
        this.key = m.key;
        this.failures = 0;
        this.setState("online");
        clearInterval(this.pingTimer);
        this.pingTimer = window.setInterval(() => this.probe(), PING_MS);
      }
      this.onMessage(m);
    };
    ws.onclose = () => {
      clearTimeout(giveUp);
      if (this.ws !== ws || movingOn) return;
      clearInterval(this.pingTimer);
      clearTimeout(this.probeTimer);
      this.myId = null;
      this.setState("offline");
      this.scheduleRetry();
    };
  }

  send(m: ClientMsg) {
    if (this.state === "online" && this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  /** 살아 있는지 ping 으로 물어보고, 10초 안에 답이 없으면 다시 연결 */
  private probe() {
    const ws = this.ws;
    if (this.state !== "online" || !ws || ws.readyState !== WebSocket.OPEN) return;
    const asked = Date.now();
    try {
      ws.send("ping");
    } catch {
      return this.revive();
    }
    clearTimeout(this.probeTimer);
    this.probeTimer = window.setTimeout(() => {
      if (this.ws === ws && this.state === "online" && this.lastHeard < asked) this.revive();
    }, PROBE_MS);
  }

  /** 답이 없는 연결을 버리고 같은 열람실에 새로 붙는다 (서버는 예전 연결을 몇 분 뒤 정리) */
  private revive() {
    clearInterval(this.pingTimer);
    clearTimeout(this.probeTimer);
    this.myId = null;
    this.setState("connecting");
    this.connect(this.room);
  }

  private scheduleRetry() {
    this.failures++;
    const wait = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** Math.min(5, this.failures - 1));
    this.retryTimer = window.setTimeout(() => this.connect(this.room), wait);
  }

  private setState(s: NetState) {
    if (s === this.state) return;
    this.state = s;
    this.onState(s);
  }
}
