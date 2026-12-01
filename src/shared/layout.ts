// 휴앤서관 한 관(館)의 배치 (좌표만). 화면(src/)과 서버(worker/)가 함께 쓴다 — 그림 코드는 넣지 않는다.
// 왼쪽은 열람실(0~320), 칸막이 벽(320~328)의 문을 지나 오른쪽은 북카페 라운지(328~560).
// 위쪽 72px 은 벽(서가·창문·벽난로), 아래는 나무 바닥.

export const ROOM_W = 560;
export const ROOM_H = 192;
export const FLOOR_Y = 72;

/** 칸막이 벽과 문 */
export const WALL_X = 320;
export const WALL_W = 8;
export const DOOR = { y0: 110, y1: 146 };
export const LOUNGE_X = WALL_X + WALL_W;

export type Zone = "reading" | "lounge";
export const ZONE_NAME: Record<Zone, string> = { reading: "열람실", lounge: "라운지" };
export const zoneAt = (x: number): Zone => (x < WALL_X + WALL_W / 2 ? "reading" : "lounge");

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
  shelf: { x: 334, w: 64 }, // 뒷벽 책장
  fire: { x: 420, w: 48 }, // 뒷벽 벽난로
  bar: { x: 510, y: 84, w: 46 }, // 차 바 (상판 위쪽)
  coffee: { x: 424, y: 114, w: 40 }, // 낮은 탁자
  sofa: { x: 414, y: 150, w: 60 }, // 벽난로를 보는 소파 (앉는 면)
  armchairs: [
    { x: 398, y: 102 },
    { x: 488, y: 102 },
  ],
  lamp: { x: 376, y: 98 }, // 스탠드 조명
  plant: { x: 540, y: 150 },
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
