// 열람실 하나 = Durable Object 하나.
// 접속 상태는 WebSocket 에 붙여 두는 작은 메모(attachment)에만 둔다 → 모두 조용히 앉아 있으면
// 객체가 잠들어도(hibernation) 상태가 남고, 깨어나는 건 메시지가 올 때뿐이라 무료 등급으로 충분하다.

import { DurableObject } from "cloudflare:workers";
import { SPAWN } from "../src/shared/layout";
import {
  ROOM_CAPACITY, MAX_MSG_LENGTH, parseClientMsg, type PeerState, type ServerMsg, type TallyKey, type VisitInfo,
} from "../src/shared/protocol";

/** 나갈 때 안내 데스크에 넘기는 한 사람 몫 (이름 없이 숫자만): 연결돼 있던 시간, 누른 것 */
export interface SessionInfo {
  ms: number;
  t: Partial<Record<TallyKey, number>>;
}

interface Conn {
  room: number;
  peer: PeerState | null; // hello 전에는 null
  win: number; // 빈도 제한 창 시작 시각
  n: number; // 창 안에서 받은 메시지 수
  lastEmote: number;
  opened: number; // 연결된 시각
  lines?: number; // 빈도 제한 창 안에서 받은 필사 줄 수
  who?: string; // 보낸 곳 요약 (같은 곳에서 너무 많이 붙지 않게)
  satAt?: number; // 앉은 시각 (책탑 높이: 나중에 들어온 사람에게 "몇 초째" 로 알려 줌)
  joined?: number; // 인사(hello)한 시각 (머문 시간 측정)
  tally?: Partial<Record<TallyKey, number>>; // 이 연결에서 누른 것 (나갈 때 안내 데스크로)
  seen?: number; // 마지막으로 메시지를 받은 시각 (ping 은 자동 응답 시각으로 따로 봄)
  key?: string; // 이 연결의 열쇠 (본인에게만 알려 줌). 다시 연결한 화면이 hello.was 로 보내면 이 연결을 정리
  op?: boolean; // 운영자·자동 점검 기기: 통계에 안 셈 (발걸음·머문 시간·누른 것·필사 줄·동시 인원)
}

const HELLO_TIMEOUT_MS = 15_000; // 인사(hello) 없이 자리만 차지하는 연결은 이 시간 뒤 정리
// 화면은 30초마다 ping 을 보낸다. 5분 넘게 아무것도 오지 않으면 (휴대폰이 잠들었거나 전파가 끊긴 채 남은 연결)
// 자리를 차지한 '유령'이 되지 않게 정리한다 (10분마다 깨어날 때). 돌아온 화면은 스스로 다시 붙는다.
const STALE_MS = 5 * 60_000;
const PER_WHO = 4; // 한 열람실에 같은 곳(같은 공인 주소)에서 붙을 수 있는 수. 넘으면 다음 열람실로 (시험할 땐 변수 PER_WHO 로 늘림)
const LOBBY_EVERY_MS = 10 * 60_000; // 사람이 있는 동안 안내 데스크에 인원을 다시 알리는 간격

const RATE_WINDOW_MS = 10_000;
const RATE_MAX = 40; // 10초에 40개 넘게 보내면 연결을 끊는다
const EMOTE_GAP_MS = 1500; // 손 흔들기·차 건네기는 1.5초에 한 번
const LINES_MAX = 30; // 10초에 셀 수 있는 필사 줄 (화면이 모아서 보내므로 넉넉히). 넘는 건 세지 않음

export class Room extends DurableObject<Env> {
  // 안내 데스크로 가는 길은 하나만 써서 알림이 보낸 순서대로 도착하게 한다
  private lobby: DurableObjectStub<import("./lobby").Lobby>;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.lobby = env.LOBBY.getByName("lobby");
    // 연결 유지용 "ping" 에는 객체를 깨우지 않고 바로 "pong"
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async fetch(request: Request): Promise<Response> {
    const room = Number(new URL(request.url).searchParams.get("room")) || 1;
    const who = request.headers.get("x-hyu-who") ?? "";
    const sameWho = this.ctx.getWebSockets().filter((w) => (w.deserializeAttachment() as Conn | null)?.who === who).length;
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);

    const perWho = Number((this.env as Env & { PER_WHO?: string }).PER_WHO) || PER_WHO;
    if (this.ctx.getWebSockets().length > ROOM_CAPACITY || (who && sameWho >= perWho)) {
      this.send(server, { t: "full", room });
      server.close(4001, "full");
      return new Response(null, { status: 101, webSocket: client });
    }
    const conn: Conn = { room, peer: null, win: Date.now(), n: 0, lastEmote: 0, opened: Date.now(), who };
    server.serializeAttachment(conn);
    // 인사 없는 연결 정리 예약 (더 이른 예약이 있으면 그대로)
    const at = await this.ctx.storage.getAlarm();
    const due = Date.now() + HELLO_TIMEOUT_MS;
    if (at === null || at > due) await this.ctx.storage.setAlarm(due);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== "string" || raw.length > MAX_MSG_LENGTH) return this.kick(ws, "bad message");
    const c = ws.deserializeAttachment() as Conn | null;
    if (!c) return this.kick(ws, "no state");

    const now = Date.now();
    if (now - c.win > RATE_WINDOW_MS) {
      c.win = now;
      c.n = 0;
      c.lines = 0;
    }
    if (++c.n > RATE_MAX) return this.kick(ws, "too many messages");
    c.seen = now;

    const m = parseClientMsg(raw);
    if (m) this.handle(ws, c, m, now);
    ws.serializeAttachment(c);
  }

  private handle(ws: WebSocket, c: Conn, m: NonNullable<ReturnType<typeof parseClientMsg>>, now: number) {
    if (!c.peer) {
      if (m.t !== "hello") return;
      // 다시 연결: 서버가 아직 끊긴 줄 모르는 예전 연결(휴대폰이 잠들며 남긴 것)을 바로 정리 → 내 자리가 비어 다시 앉을 수 있다
      if (m.was) this.replaceOld(ws, m.was);
      const peer: PeerState = {
        id: crypto.randomUUID().slice(0, 8),
        name: m.name,
        look: m.look,
        x: SPAWN.x,
        y: SPAWN.y,
        seat: null,
        status: null,
        book: null,
      };
      c.peer = peer;
      c.joined = now;
      c.op = m.op === true;
      c.key = crypto.randomUUID().replace(/-/g, "");
      ws.serializeAttachment(c);
      this.send(ws, { t: "welcome", id: peer.id, room: c.room, peers: this.peers(true).filter((p) => p.id !== peer.id), key: c.key });
      this.broadcast({ t: "join", peer }, ws);
      const counted = !m.re && !c.op;
      this.ctx.waitUntil(this.tellLobby(c.room, counted, counted ? m.v : undefined));
      return;
    }

    const p = c.peer;
    switch (m.t) {
      case "move":
        p.x = m.x;
        p.y = m.y;
        p.seat = null;
        c.satAt = undefined;
        p.status = null;
        p.book = null;
        this.broadcast({ t: "move", id: p.id, x: m.x, y: m.y }, ws);
        break;
      case "sit":
        if (this.peers().some((o) => o.id !== p.id && o.seat === m.seat)) {
          this.send(ws, { t: "seatTaken", seat: m.seat });
          break;
        }
        p.seat = m.seat;
        c.satAt = now;
        this.broadcast({ t: "sit", id: p.id, seat: m.seat }, ws);
        break;
      case "stand":
        p.seat = null;
        c.satAt = undefined;
        p.status = null;
        p.book = null;
        this.broadcast({ t: "stand", id: p.id }, ws);
        break;
      case "status":
        if (!p.seat) break;
        p.status = m.s;
        p.book = m.book ?? null;
        this.broadcast({ t: "status", id: p.id, s: m.s, book: p.book }, ws);
        break;
      case "emote":
        if (now - c.lastEmote < EMOTE_GAP_MS) break;
        if (m.to && !this.peers().some((o) => o.id === m.to)) break;
        c.lastEmote = now;
        this.broadcast({ t: "emote", id: p.id, k: m.k, ...(m.to ? { to: m.to } : {}) }, ws);
        break;
      case "line": {
        const n = Math.min(m.n, LINES_MAX - (c.lines ?? 0));
        if (n <= 0) break;
        c.lines = (c.lines ?? 0) + n;
        if (!c.op) this.ctx.waitUntil(this.lobby.addLines(n).catch(() => {}));
        break;
      }
      case "tally": {
        if (c.op) break;
        const t = (c.tally ??= {});
        t[m.k] = Math.min(50, (t[m.k] ?? 0) + 1);
        break;
      }
      case "hello":
        break; // 이미 들어와 있음
    }
  }

  /**
   * 1) 인사 없이 15초 넘게 붙어 있는 연결을 닫는다.
   * 2) 사람이 있으면 안내 데스크에 인원을 다시 알리고 10분 뒤에 또 깨어난다.
   */
  async alarm() {
    const now = Date.now();
    let waiting = false;
    let room = 0;
    for (const ws of this.ctx.getWebSockets()) {
      const c = ws.deserializeAttachment() as Conn | null;
      if (!c) continue;
      room = c.room;
      if (c.peer) {
        const pong = this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0;
        if (now - Math.max(c.seen ?? 0, c.joined ?? c.opened, pong) > STALE_MS) this.kick(ws, "stale");
        continue;
      }
      if (now - c.opened >= HELLO_TIMEOUT_MS) {
        try {
          ws.close(4002, "no hello");
        } catch {
          /* 이미 닫힘 */
        }
      } else waiting = true;
    }
    const people = this.peers().length;
    if (people > 0 && room) await this.tellLobby(room, false);
    if (waiting) await this.ctx.storage.setAlarm(now + HELLO_TIMEOUT_MS);
    else if (people > 0) await this.ctx.storage.setAlarm(now + LOBBY_EVERY_MS);
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string) {
    this.left(ws);
    // 닫기 인사에 답해서 연결을 마무리
    try {
      if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) ws.close(code, reason);
      else ws.close();
    } catch {
      /* 이미 닫힘 */
    }
  }

  async webSocketError(ws: WebSocket) {
    this.left(ws);
  }

  private left(ws: WebSocket) {
    const c = ws.deserializeAttachment() as Conn | null;
    if (!c?.peer) return;
    const id = c.peer.id;
    // 머문 시간(최대 12시간)과 누른 것을 나갈 때 한 번에 넘긴다 (따로 부르지 않아 요청 수가 늘지 않음)
    const session: SessionInfo = { ms: Math.min(12 * 3600_000, Math.max(0, Date.now() - (c.joined ?? Date.now()))), t: c.tally ?? {} };
    const op = c.op;
    c.peer = null;
    c.tally = undefined;
    ws.serializeAttachment(c);
    this.broadcast({ t: "leave", id }, ws);
    this.ctx.waitUntil(this.tellLobby(c.room, false, undefined, op ? undefined : session));
  }

  /** 안내 데스크에 이 열람실 인원을 알림 (실패해도 열람실은 그대로) */
  private async tellLobby(room: number, joined: boolean, visit?: VisitInfo, session?: SessionInfo) {
    try {
      // 인원 알림 + 발걸음 + 측정을 한 번에 (요청 수 아끼기). real: 운영자·자동 점검을 뺀 인원 (동시 최고 인원용)
      let count = 0;
      let real = 0;
      for (const ws of this.ctx.getWebSockets()) {
        const c = ws.deserializeAttachment() as Conn | null;
        if (!c?.peer) continue;
        count++;
        if (!c.op) real++;
      }
      await this.lobby.report(room, count, joined, visit, session, real);
    } catch {
      /* 안내 데스크가 잠깐 안 돼도 무시 */
    }
  }

  /** 열쇠가 같은 예전 연결을 정리 (열쇠는 그 연결 본인에게만 보냈으니 남의 연결은 정리할 수 없다) */
  private replaceOld(ws: WebSocket, key: string) {
    for (const o of this.ctx.getWebSockets()) {
      if (o === ws) continue;
      const oc = o.deserializeAttachment() as Conn | null;
      if (oc?.key === key) this.kick(o, "replaced");
    }
  }

  private kick(ws: WebSocket, reason: string) {
    this.left(ws);
    try {
      ws.close(4008, reason);
    } catch {
      /* 이미 닫힘 */
    }
  }

  /** withSat: 앉은 사람에게 "몇 초째 앉아 있는지" 를 붙임 (새로 들어온 사람에게 보내는 목록) */
  private peers(withSat = false): PeerState[] {
    const out: PeerState[] = [];
    const now = Date.now();
    for (const ws of this.ctx.getWebSockets()) {
      const c = ws.deserializeAttachment() as Conn | null;
      if (!c?.peer) continue;
      out.push(withSat && c.peer.seat && c.satAt ? { ...c.peer, sat: Math.floor((now - c.satAt) / 1000) } : c.peer);
    }
    return out;
  }

  private send(ws: WebSocket, msg: ServerMsg) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      /* 닫히는 중 */
    }
  }

  private broadcast(msg: ServerMsg, except?: WebSocket) {
    const text = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except) continue;
      const c = ws.deserializeAttachment() as Conn | null;
      if (!c?.peer) continue; // 아직 인사 전인 연결에는 보내지 않음
      try {
        ws.send(text);
      } catch {
        /* 닫히는 중 */
      }
    }
  }
}
