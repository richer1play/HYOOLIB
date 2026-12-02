// 화면 ↔ 서버 메시지 형식. "가벼움" 원칙: 위치를 흘려보내지 않고, 일이 생길 때만 짧은 이벤트를 보낸다.
// 서버는 여기 parseClientMsg 를 통과한 메시지만 받아들인다.

import { ROOM_W, ROOM_H, SEAT_IDS } from "./layout";
import { isValidNickname } from "./names";
import { CATALOG_IDS } from "./catalog";

/** 열람실 하나의 정원 (= 좌석 수). 꽉 차면 다음 열람실로 */
export const ROOM_CAPACITY = 16;
export const MAX_ROOMS = 50;

export const STATUSES = ["reading", "studying", "music", "tea", "writing"] as const;
/** 작품 id 를 함께 보내는 상태 (읽기, 필사) */
export const BOOK_STATUSES: readonly StatusId[] = ["reading", "writing"];
export type StatusId = (typeof STATUSES)[number];

/** 손 흔들기, 차 건네기 */
export const EMOTES = ["wave", "tea"] as const;
export type EmoteId = (typeof EMOTES)[number];

/** [머리 모양, 머리색, 옷] 번호. 화면은 개수로 나눈 나머지를 쓰므로 서버는 범위만 본다 */
export type LookTuple = [number, number, number];

export interface PeerState {
  id: string;
  name: string;
  look: LookTuple;
  x: number; // 마지막으로 가려던 곳 (나중에 들어온 사람에게 보여줄 위치)
  y: number;
  seat: string | null;
  status: StatusId | null;
  book: string | null; // 서가에서 읽거나 옮겨 적는 작품 id (목록에 있는 것만)
  sat?: number; // 앉은 지 몇 초째 (들어올 때 받는 목록에만. 책탑 높이용)
}

export type ClientMsg =
  | { t: "hello"; name: string; look: LookTuple; re?: true } // re: 다시 연결 (발걸음 수에 안 셈)
  | { t: "move"; x: number; y: number }
  | { t: "sit"; seat: string }
  | { t: "stand" }
  | { t: "status"; s: StatusId | null; book?: string }
  | { t: "emote"; k: EmoteId; to?: string }
  | { t: "line"; n: number }; // 필사 n줄 (모아서 보냄, 글자는 보내지 않음)

export type ServerMsg =
  | { t: "welcome"; id: string; room: number; peers: PeerState[] }
  | { t: "full"; room: number }
  | { t: "join"; peer: PeerState }
  | { t: "leave"; id: string }
  | { t: "move"; id: string; x: number; y: number }
  | { t: "sit"; id: string; seat: string }
  | { t: "stand"; id: string }
  | { t: "status"; id: string; s: StatusId | null; book: string | null }
  | { t: "emote"; id: string; k: EmoteId; to?: string }
  | { t: "seatTaken"; seat: string };

/** GET /api/rooms 응답: 사람이 있는 열람실과 오늘의 숫자 (날짜는 한국 시각) */
export interface LobbySnapshot {
  capacity: number;
  rooms: { n: number; count: number }[];
  today: { date: string; visits: number; lines: number };
}

export const MAX_MSG_LENGTH = 512;

// ── 의견 보내기 (POST /api/feedback) ─ 운영자에게만 전해지고 다른 사람에게는 보내지 않는다 ──
export const FEEDBACK_KINDS = ["좋아요", "불편해요", "바라요"] as const;
/** 광고 문의도 같은 의견함으로 온다 (이때만 연락처를 받는다) */
export const AD_INQUIRY = "광고 문의";
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number] | typeof AD_INQUIRY;
export const FEEDBACK_MAX = 500;
export const CONTACT_MAX = 80;
/** 의견함에 남겨 두는 기간 (연락처가 담긴 광고 문의 포함, 지나면 지움) */
export const FEEDBACK_KEEP_DAYS = 180;

export interface FeedbackIn {
  kind: FeedbackKind | null;
  text: string;
  contact?: string;
}

export function parseFeedback(v: unknown): FeedbackIn | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.text !== "string") return null;
  const text = o.text.replace(/\r\n?/g, "\n").trim();
  if (!text || text.length > FEEDBACK_MAX) return null;
  if (o.kind === AD_INQUIRY) {
    // 답장할 곳이 없으면 상담을 할 수 없다
    if (typeof o.contact !== "string") return null;
    const contact = o.contact.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
    if (contact.length < 3 || contact.length > CONTACT_MAX) return null;
    return { kind: AD_INQUIRY, text, contact };
  }
  const kind = (FEEDBACK_KINDS as readonly string[]).includes(o.kind as string) ? (o.kind as FeedbackKind) : null;
  return { kind, text };
}

const isInt = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;

const clampCoord = (v: unknown, hi: number): number | null =>
  typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(hi, Math.round(v))) : null;

/** 받은 글자를 검사해서 올바른 메시지면 돌려주고, 아니면 null */
export function parseClientMsg(raw: string): ClientMsg | null {
  if (raw.length > MAX_MSG_LENGTH) return null;
  let m: Record<string, unknown>;
  try {
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    m = v as Record<string, unknown>;
  } catch {
    return null;
  }
  switch (m.t) {
    case "hello": {
      const look = m.look;
      if (!isValidNickname(m.name)) return null;
      if (!Array.isArray(look) || look.length !== 3 || !look.every((n) => isInt(n, 0, 31))) return null;
      return { t: "hello", name: m.name, look: [look[0], look[1], look[2]], ...(m.re === true ? { re: true as const } : {}) };
    }
    case "move": {
      const x = clampCoord(m.x, ROOM_W);
      const y = clampCoord(m.y, ROOM_H);
      return x === null || y === null ? null : { t: "move", x, y };
    }
    case "sit":
      return typeof m.seat === "string" && SEAT_IDS.has(m.seat) ? { t: "sit", seat: m.seat } : null;
    case "stand":
      return { t: "stand" };
    case "status": {
      if (m.s === null) return { t: "status", s: null };
      if (!STATUSES.includes(m.s as StatusId)) return null;
      if (m.book !== undefined && !(typeof m.book === "string" && CATALOG_IDS.has(m.book))) return null;
      return { t: "status", s: m.s as StatusId, ...(BOOK_STATUSES.includes(m.s as StatusId) && m.book ? { book: m.book as string } : {}) };
    }
    case "emote": {
      if (!EMOTES.includes(m.k as EmoteId)) return null;
      if (m.to !== undefined && !(typeof m.to === "string" && m.to.length <= 16)) return null;
      return { t: "emote", k: m.k as EmoteId, ...(m.to ? { to: m.to as string } : {}) };
    }
    case "line":
      return isInt(m.n, 1, 30) ? { t: "line", n: m.n } : null;
    default:
      return null;
  }
}
