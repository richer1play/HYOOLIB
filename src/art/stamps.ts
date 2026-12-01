// 열람 도장: 귀여운 빨간 도장 세 가지(고양이 발바닥, 꽃, 하트)를 날마다 돌아가며 찍는다.
// 잉크가 덜 묻은 것처럼 몇 칸을 비워 손으로 찍은 느낌을 낸다 (날짜마다 같은 모양).

import { rng } from "./hd/px";

const SHAPES: string[][] = [
  // 고양이 발바닥
  [
    "..rr...rr..",
    "..rr...rr..",
    "...........",
    "rr.......rr",
    "rr..rrr..rr",
    "...rrrrr...",
    "..rrrrrrr..",
    ".rrrrrrrrr.",
    ".rrrrrrrrr.",
    "..rrr.rrr..",
  ],
  // 꽃
  [
    "....rrr....",
    "...rrrrr...",
    ".rr.rrr.rr.",
    "rrrr...rrrr",
    "rrr..r..rrr",
    ".r..rrr..r.",
    "rrr..r..rrr",
    "rrrr...rrrr",
    ".rr.rrr.rr.",
    "...rrrrr...",
    "....rrr....",
  ],
  // 하트
  [
    ".rrr...rrr.",
    "rrrrr.rrrrr",
    "rr.rrrrrrrr",
    "r.rrrrrrrrr",
    "rrrrrrrrrrr",
    ".rrrrrrrrr.",
    "..rrrrrrr..",
    "...rrrrr...",
    "....rrr....",
    ".....r.....",
  ],
];

export const STAMP_INK = "#c8443a";
export const STAMP_NAMES = ["고양이 발바닥", "꽃", "하트"];

const cache = new Map<number, HTMLCanvasElement>();

/** day: 날짜 번호(예: 1970년부터 며칠째). 11x11 픽셀 도장 */
export function stampSprite(day: number): HTMLCanvasElement {
  let c = cache.get(day);
  if (c) return c;
  const rows = SHAPES[((day % SHAPES.length) + SHAPES.length) % SHAPES.length];
  c = document.createElement("canvas");
  c.width = 11;
  c.height = 11;
  const ctx = c.getContext("2d")!;
  const r = rng(day * 2654435761);
  const top = Math.floor((11 - rows.length) / 2);
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch !== "r") return;
      const v = r();
      if (v < 0.07) return; // 잉크가 덜 묻은 칸
      ctx.fillStyle = v < 0.2 ? "rgba(200, 68, 58, 0.7)" : STAMP_INK;
      ctx.fillRect(x, y + top, 1, 1);
    }),
  );
  cache.set(day, c);
  return c;
}

/** 기기 날짜 → 날짜 번호 */
export const dayNumber = (d: Date) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / 86_400_000);
