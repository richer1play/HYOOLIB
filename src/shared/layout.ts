// 열람실 배치 (좌표만). 화면(src/)과 서버(worker/)가 함께 쓴다 — 그림 코드는 넣지 않는다.
// 방은 320x192 픽셀. 위쪽 72px 은 벽(서가·창문), 아래는 나무 바닥.

export const ROOM_W = 320;
export const ROOM_H = 192;
export const FLOOR_Y = 72;

/** 책상 위치. 좌석은 책상마다 북쪽 4개(정면이 보임) + 남쪽 4개(뒷모습). */
export const TABLES = [
  { x: 36, y: 104, w: 108 },
  { x: 176, y: 104, w: 108 },
];
const SEAT_OFFSETS = [14, 34, 74, 94];

export interface Seat {
  id: string;
  x: number; // 캐릭터 중심 x
  side: "north" | "south";
  table: number;
}

export const SEATS: Seat[] = TABLES.flatMap((t, ti) =>
  SEAT_OFFSETS.flatMap((dx, si) => [
    { id: `t${ti + 1}n${si + 1}`, x: t.x + dx, side: "north" as const, table: ti },
    { id: `t${ti + 1}s${si + 1}`, x: t.x + dx, side: "south" as const, table: ti },
  ]),
);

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
