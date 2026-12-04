// 열람실의 "규칙" 데이터: 어디를 걸을 수 있는지, 좌석·소품을 누르면 어디로 가는지.
// 그림은 art/room.ts, 여기는 좌표와 충돌만.

import {
  ROOM_W, ROOM_H, TABLES, SEATS, PROPS, SPAWN, LOUNGE, WALL_X, WALL_W, DOOR, ZONES, zoneAt, ZONE_NAME, type Seat, type Zone,
} from "../shared/layout";
import { SEASON } from "../state/season";

export { ROOM_W, ROOM_H, TABLES, SEATS, SPAWN, PROPS, LOUNGE, ZONES, zoneAt, ZONE_NAME };
export type { Seat, Zone };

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
    ? { x: 291, y: 80, w: 27, h: 26 } // 트리 + 선물 (책상이 막는 끝 286 과 사이 5px: 4px 격자 한 줄이 지나감, docs/PLAN.md 22단계)
    : { x: PROPS.plantR.x, y: PROPS.plantR.y, w: 16, h: 30 },
  { x: PROPS.cat.x - 2, y: PROPS.cat.y + 2, w: 18, h: 8 },
  { x: PROPS.donate.x - 1, y: PROPS.donate.y + 8, w: 18, h: 8 }, // 후원함 (윗부분은 앞으로 지나가도 됨)
  // 칸막이 벽 (문 자리만 비움)
  { x: WALL_X - 2, y: 72, w: WALL_W + 4, h: DOOR.y0 - 72 },
  { x: WALL_X - 2, y: DOOR.y1, w: WALL_W + 4, h: ROOM_H - DOOR.y1 },
  // 라운지
  { x: LOUNGE.bar.x - 2, y: 78, w: LOUNGE.bar.w + 4, h: 30 },
  { x: LOUNGE.coffee.x - 2, y: LOUNGE.coffee.y - 2, w: LOUNGE.coffee.w + 4, h: 14 },
  { x: LOUNGE.sofa.x - 2, y: LOUNGE.sofa.y - 8, w: LOUNGE.sofa.w + 4, h: 14 },
  ...LOUNGE.armchairs.map((a) => ({ x: a.x - 11, y: a.y - 8, w: 22, h: 12 })),
  { x: LOUNGE.lamp.x - 4, y: LOUNGE.lamp.y - 4, w: 8, h: 6 },
  { x: LOUNGE.plant.x, y: LOUNGE.plant.y, w: 16, h: 30 },
  { x: LOUNGE.goods.x - 2, y: LOUNGE.goods.y + 18, w: 38, h: 12 }, // 소품 진열대 (아래 장만 막음)
];

const MARGIN = 6; // 방 가장자리 여백

export function isWalkable(x: number, y: number): boolean {
  if (x < MARGIN || x > ROOM_W - MARGIN || y < MARGIN || y > ROOM_H - 3) return false;
  return !BLOCKERS.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
}

/** 좌석에 앉기 전에 서는 자리 (발 위치) */
export function seatApproach(s: Seat): { x: number; y: number } {
  switch (s.kind) {
    case "desk":
      return s.side === "north" ? { x: s.x, y: s.y - 6 } : { x: s.x, y: s.y + 32 };
    case "armchair":
      return { x: s.x, y: s.y + 12 };
    case "sofa":
      return { x: s.x, y: s.y + 16 };
    case "stool":
      return { x: s.x, y: s.y + 34 };
  }
}

/** 앉은 캐릭터의 머리 꼭대기 - (8, 0) (말풍선·이름표 위치 계산용, 논리 좌표) */
export function seatSpritePos(s: Seat): { x: number; y: number } {
  switch (s.kind) {
    case "desk":
      return s.side === "north" ? { x: s.x - 8, y: s.y - 16 } : { x: s.x - 8, y: s.y - 1 };
    case "armchair":
      return { x: s.x - 8, y: s.y - 18 };
    case "sofa":
      return { x: s.x - 8, y: s.y - 20 };
    case "stool":
      return { x: s.x - 8, y: s.y - 1 };
  }
}

// ── 누를 수 있는 것들 ───────────────────────────────

export type Spot = "stand" | "shelf" | "music" | "cat" | "window" | "donate" | "fire" | "bar" | "goods" | "door";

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
  // 라운지
  { id: "shelf", hit: { x: LOUNGE.shelf.x, y: 8, w: LOUNGE.shelf.w, h: 64 }, approach: { x: LOUNGE.shelf.x + 30, y: 86 } },
  { id: "shelf", hit: { x: LOUNGE.shelf2.x, y: 8, w: LOUNGE.shelf2.w, h: 64 }, approach: { x: LOUNGE.shelf2.x + 26, y: 86 } },
  // 문: 누르면 건너편 방으로 걸어간다 (지나가는 순간 화면 전환)
  { id: "door", hit: { x: WALL_X - 18, y: DOOR.y0 - 22, w: 22, h: DOOR.y1 - DOOR.y0 + 30 }, approach: { x: WALL_X + WALL_W + 14, y: (DOOR.y0 + DOOR.y1) / 2 } },
  { id: "door", hit: { x: WALL_X + WALL_W - 4, y: DOOR.y0 - 22, w: 22, h: DOOR.y1 - DOOR.y0 + 30 }, approach: { x: WALL_X - 14, y: (DOOR.y0 + DOOR.y1) / 2 } },
  { id: "fire", hit: { x: LOUNGE.fire.x, y: 20, w: LOUNGE.fire.w, h: 56 }, approach: { x: LOUNGE.fire.x + 24, y: 104 } },
  // 바: 벽 선반부터 카운터 앞판 아래(108)까지. 카운터 앞 의자(바 의자)는 앉는 자리이고, 앉으면 바가 열린다
  { id: "bar", hit: { x: LOUNGE.bar.x - 4, y: 14, w: LOUNGE.bar.w + 8, h: 94 }, approach: { x: LOUNGE.bar.x + 23, y: 118 } },
  { id: "goods", hit: { x: LOUNGE.goods.x - 2, y: LOUNGE.goods.y - 12, w: 38, h: 44 }, approach: { x: LOUNGE.goods.x + 17, y: LOUNGE.goods.y + 38 } },
];

function inRect(x: number, y: number, r: Rect) {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

/** 좌석을 누르는 영역 (의자·앉은 사람) */
export function seatRect(s: Seat): Rect {
  return s.kind === "desk"
    ? s.side === "north"
      ? { x: s.x - 8, y: s.y - 18, w: 16, h: 20 }
      : { x: s.x - 8, y: s.y + 9, w: 16, h: 18 }
    : s.kind === "armchair"
      ? { x: s.x - 10, y: s.y - 18, w: 20, h: 24 }
      : s.kind === "sofa"
        ? { x: s.x - 8, y: s.y - 14, w: 16, h: 22 }
        : { x: s.x - 7, y: s.y + 4, w: 14, h: 24 };
}

/** 클릭한 곳이 어떤 좌석인지 */
export function seatAt(x: number, y: number): Seat | undefined {
  return SEATS.find((s) => inRect(x, y, seatRect(s)));
}

export function spotAt(x: number, y: number): SpotDef | undefined {
  return SPOTS.find((s) => inRect(x, y, s.hit));
}

/** 좌석과 장소가 겹친 곳을 누르면 앞에 그려진 것(아래쪽 끝이 더 아래)이 먼저.
    예: '신간' 팻말 윗부분은 뒤 의자보다 앞 → 매대, 바 의자는 카운터보다 앞 → 앉기 */
export function tapTarget(x: number, y: number): { seat?: Seat; spot?: SpotDef } {
  const seat = seatAt(x, y);
  const spot = spotAt(x, y);
  if (seat && spot) {
    const r = seatRect(seat);
    return spot.hit.y + spot.hit.h > r.y + r.h ? { spot } : { seat };
  }
  return { seat, spot };
}
