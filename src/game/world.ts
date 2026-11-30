// 열람실의 "규칙" 데이터: 어디를 걸을 수 있는지, 좌석·소품을 누르면 어디로 가는지.
// 그림은 art/room.ts, 여기는 좌표와 충돌만.

import { ROOM_W, ROOM_H, TABLES, SEATS, PROPS, SPAWN, type Seat } from "../shared/layout";
import { SEASON } from "../state/season";

export { ROOM_W, ROOM_H, TABLES, SEATS, SPAWN, PROPS };
export type { Seat };

/** 캐릭터 발 위치 기준으로 못 가는 사각형들 */
interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const BLOCKERS: Rect[] = [
  { x: 0, y: 0, w: ROOM_W, h: 80 }, // 벽
  ...TABLES.map((t) => ({ x: t.x - 2, y: t.y - 2, w: t.w + 4, h: 28 })), // 책상 + 남쪽 의자
  { x: PROPS.stand.x - 2, y: PROPS.stand.y - 6, w: 56, h: 48 },
  { x: PROPS.music.x - 2, y: PROPS.music.y - 2, w: 48, h: 32 },
  { x: PROPS.plantL.x, y: PROPS.plantL.y, w: 16, h: 30 },
  SEASON === "christmas"
    ? { x: 284, y: 80, w: 32, h: 26 } // 트리 + 선물
    : { x: PROPS.plantR.x, y: PROPS.plantR.y, w: 16, h: 30 },
  { x: PROPS.cat.x - 2, y: PROPS.cat.y + 2, w: 18, h: 8 },
  { x: PROPS.donate.x - 1, y: PROPS.donate.y + 8, w: 18, h: 8 }, // 기증함 (윗부분은 앞으로 지나가도 됨)
];

const MARGIN = 6; // 방 가장자리 여백

export function isWalkable(x: number, y: number): boolean {
  if (x < MARGIN || x > ROOM_W - MARGIN || y < MARGIN || y > ROOM_H - 3) return false;
  return !BLOCKERS.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
}

/** 좌석에 앉기 전에 서는 자리 (발 위치) */
export function seatApproach(s: Seat): { x: number; y: number } {
  const t = TABLES[s.table];
  return s.side === "north" ? { x: s.x, y: t.y - 6 } : { x: s.x, y: t.y + 32 };
}

/** 앉은 캐릭터의 그림 왼쪽 위 좌표 */
export function seatSpritePos(s: Seat): { x: number; y: number } {
  const t = TABLES[s.table];
  return s.side === "north" ? { x: s.x - 8, y: t.y - 16 } : { x: s.x - 8, y: t.y - 1 };
}

// ── 누를 수 있는 것들 ───────────────────────────────

export type Spot = "stand" | "shelf" | "music" | "cat" | "window" | "donate";

interface SpotDef {
  id: Spot;
  hit: Rect; // 그림 위 클릭 영역
  approach: { x: number; y: number };
}

export const SPOTS: SpotDef[] = [
  { id: "stand", hit: { x: PROPS.stand.x, y: PROPS.stand.y - 12, w: 52, h: 56 }, approach: { x: 72, y: 166 } },
  { id: "music", hit: { x: PROPS.music.x, y: PROPS.music.y - 10, w: 46, h: 40 }, approach: { x: 256, y: 172 } },
  { id: "cat", hit: { x: PROPS.cat.x - 2, y: PROPS.cat.y - 2, w: 18, h: 12 }, approach: { x: 190, y: 166 } },
  { id: "donate", hit: { x: PROPS.donate.x - 1, y: PROPS.donate.y - 2, w: 18, h: 18 }, approach: { x: PROPS.donate.x - 8, y: PROPS.donate.y + 12 } },
  { id: "shelf", hit: { x: 6, y: 8, w: 116, h: 64 }, approach: { x: 64, y: 86 } },
  { id: "shelf", hit: { x: 198, y: 8, w: 116, h: 64 }, approach: { x: 256, y: 86 } },
  { id: "window", hit: { x: 126, y: 8, w: 68, h: 64 }, approach: { x: 160, y: 86 } },
];

function inRect(x: number, y: number, r: Rect) {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

/** 클릭한 곳이 어떤 좌석인지 (의자·앉은 사람 영역) */
export function seatAt(x: number, y: number): Seat | undefined {
  return SEATS.find((s) => {
    const t = TABLES[s.table];
    const r =
      s.side === "north"
        ? { x: s.x - 8, y: t.y - 18, w: 16, h: 20 }
        : { x: s.x - 8, y: t.y + 9, w: 16, h: 18 };
    return inRect(x, y, r);
  });
}

export function spotAt(x: number, y: number): SpotDef | undefined {
  return SPOTS.find((s) => inRect(x, y, s.hit));
}
