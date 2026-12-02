// 휴앤서관 한 관(館)의 배치 (좌표만). 화면(src/)과 서버(worker/)가 함께 쓴다 — 그림 코드는 넣지 않는다.
// 좌표는 이어져 있지만 화면에서는 방 하나씩만 보인다(게임처럼 문을 지나면 화면 전환):
// 왼쪽 열람실(0~324), 칸막이 벽(320~328)의 문, 오른쪽 북카페 라운지(324~648).
// 위쪽 72px 은 벽(서가·창문·벽난로), 아래는 나무 바닥.

export const ROOM_W = 648;
export const ROOM_H = 192;
export const FLOOR_Y = 72;

/** 칸막이 벽과 문 */
export const WALL_X = 320;
export const WALL_W = 8;
export const DOOR = { y0: 110, y1: 146 };
export const LOUNGE_X = WALL_X + WALL_W;

export type Zone = "reading" | "lounge";
export const ZONE_NAME: Record<Zone, string> = { reading: "열람실", lounge: "라운지" };
const SPLIT = WALL_X + WALL_W / 2;
/** 화면에 보이는 방 범위 (논리 x). 문 너머가 조금 보이도록 칸막이보다 6px 더 */
export const ZONES: Record<Zone, { x0: number; x1: number }> = {
  reading: { x0: 0, x1: WALL_X + WALL_W + 6 },
  lounge: { x0: WALL_X - 6, x1: ROOM_W },
};
export const zoneAt = (x: number): Zone => (x < SPLIT ? "reading" : "lounge");

/** 책상 위치. 좌석은 책상마다 북쪽 4개(정면이 보임) + 남쪽 4개(뒷모습). */
export const TABLES = [
  { x: 36, y: 104, w: 108 },
  { x: 176, y: 104, w: 108 },
];
const SEAT_OFFSETS = [14, 34, 74, 94];

export interface Seat {
  id: string;
  x: number; // 캐릭터 중심 x
  /** north = 얼굴이 보이게 앉음, south = 뒷모습 */
  side: "north" | "south";
  table: number; // 열람실 책상 번호 (라운지 자리는 -1)
  kind: "desk" | "armchair" | "sofa" | "stool";
  y: number; // 기준 y: 책상·바는 상판 위쪽, 안락의자·소파는 앉는 면
}

/** 라운지 (북카페) */
export const LOUNGE = {
  shelf: { x: 336, w: 64 }, // 뒷벽 책장 (왼쪽)
  shelf2: { x: 522, w: 56 }, // 뒷벽 책장 (오른쪽)
  fire: { x: 464, w: 48 }, // 뒷벽 벽난로 (가운데)
  bar: { x: 590, y: 84, w: 50 }, // 차 바 (상판 위쪽)
  coffee: { x: 468, y: 114, w: 40 }, // 낮은 탁자
  sofa: { x: 458, y: 150, w: 60 }, // 벽난로를 보는 소파 (앉는 면)
  armchairs: [
    { x: 440, y: 102 },
    { x: 536, y: 102 },
  ],
  lamp: { x: 418, y: 98 }, // 스탠드 조명
  plant: { x: 620, y: 150 },
  goods: { x: 350, y: 146 }, // 독서 소품 진열대 (문 들어와 왼쪽 아래, 광고 자리)
};

export const SEATS: Seat[] = [
  ...TABLES.flatMap((t, ti) =>
    SEAT_OFFSETS.flatMap((dx, si) => [
      { id: `t${ti + 1}n${si + 1}`, x: t.x + dx, side: "north" as const, table: ti, kind: "desk" as const, y: t.y },
      { id: `t${ti + 1}s${si + 1}`, x: t.x + dx, side: "south" as const, table: ti, kind: "desk" as const, y: t.y },
    ]),
  ),
  ...LOUNGE.armchairs.map((a, i) => ({ id: `la${i + 1}`, x: a.x, side: "north" as const, table: -1, kind: "armchair" as const, y: a.y })),
  ...[12, 30, 48].map((dx, i) => ({ id: `ls${i + 1}`, x: LOUNGE.sofa.x + dx, side: "south" as const, table: -1, kind: "sofa" as const, y: LOUNGE.sofa.y })),
  ...[12, 34].map((dx, i) => ({ id: `lb${i + 1}`, x: LOUNGE.bar.x + dx, side: "south" as const, table: -1, kind: "stool" as const, y: LOUNGE.bar.y })),
];

export const SEAT_IDS = new Set(SEATS.map((s) => s.id));

/** 소품 위치 (방 좌표, 왼쪽 위 기준) */
export const PROPS = {
  stand: { x: 12, y: 140 },
  music: { x: 266, y: 150 },
  plantL: { x: 4, y: 76 },
  plantR: { x: 300, y: 76 },
  cat: { x: 196, y: 152 },
  donate: { x: 188, y: 172 }, // 후원함 (입구 오른쪽)
};

/** 입장 위치 (입구 매트) */
export const SPAWN = { x: 160, y: 186 };
