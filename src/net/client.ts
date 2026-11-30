// 열람실 서버 연결. 끊기면 다시 붙고, 꽉 찬 열람실이면 다음 열람실로 간다.
// 서버가 없으면(개발 서버 등) 조용히 "혼자 보는 중" 으로 남는다.

import { MAX_ROOMS, type ClientMsg, type ServerMsg } from "../shared/protocol";

export type NetState = "connecting" | "online" | "offline";

const PING_MS = 30_000;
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

  /** hello: 연결될 때마다 처음 보낼 인사 (이름·모습) */
  constructor(private hello: () => ClientMsg) {
    document.addEventListener("visibilitychange", () => {
      // 휴대폰에서 다른 앱에 갔다 오면 연결이 끊겨 있을 수 있다
      if (document.visibilityState === "visible" && this.state === "offline") this.connect(this.room);
    });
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

    ws.onopen = () => ws.send(JSON.stringify(this.hello()));
    ws.onmessage = (e) => {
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
        this.failures = 0;
        this.setState("online");
        clearInterval(this.pingTimer);
        this.pingTimer = window.setInterval(() => ws.readyState === WebSocket.OPEN && ws.send("ping"), PING_MS);
      }
      this.onMessage(m);
    };
    ws.onclose = () => {
      clearTimeout(giveUp);
      if (this.ws !== ws || movingOn) return;
      clearInterval(this.pingTimer);
      this.myId = null;
      this.setState("offline");
      this.scheduleRetry();
    };
  }

  send(m: ClientMsg) {
    if (this.state === "online" && this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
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
