// HD 미니미 (26x32). 머리 3종(단발·똥머리·비니) × 자세 5종 × 걸음 3프레임.
// 색은 art/minimi.ts 의 Variant(꾸미기 결과)를 그대로 쓴다. 한 번 그린 것은 캐시.

import { Px, canvas } from "./px";
import type { Variant } from "../minimi";

export const CW = 26;
export const CH = 32;
/** 서 있는 그림에서 발 기준 → 그림 왼쪽 위 */
export const FOOT_X = 13;
export const FOOT_Y = 32;
/** 앉은 그림 높이 (책상이 아래를 가림) */
export const SIT_H = 27;

export type HdPose = "front" | "back" | "side" | "sit" | "sitBack";
export type HdFrame = 0 | 1 | 2;

const OUT = "#4a2e2e";
const SKIN = "#f6d2b8";
const SKIN_S = "#e4ae94";
const BLUSH = "#f08f8a";
const MOUTH = "#c26a62";
const PANTS = "#4a4058";
const SHOES = "#5a3a2a";
const CX = 13;
const CY = 12; // 머리 가운데

type V = Variant;

function hairCap(p: Px, v: V, rows: number) {
  // 머리 윗부분 (뚜껑): CY-9 ~ CY-9+rows
  for (let dy = -9; dy < -9 + rows; dy++) {
    const half = Math.round(10 * Math.sqrt(Math.max(0, 1 - (dy * dy) / 90)));
    p.hline(CX - half, CY + dy, half * 2 + 1, dy === -9 ? OUT : v.hair[0]);
  }
}

function extras(p: Px, v: V, side: boolean) {
  if (v.style === "buns") {
    const xs = side ? [CX - 6] : [CX - 8, CX + 8];
    for (const bx of xs) {
      p.ellipse(bx, CY - 9, 4, 3, OUT);
      p.ellipse(bx, CY - 9, 3, 2, v.hair[0]);
      p.px(bx - 1, CY - 10, v.hair[2]);
    }
  }
  if (v.style === "beanie" && v.hat) {
    for (let dy = -11; dy <= -4; dy++) {
      const half = Math.round(11 * Math.sqrt(Math.max(0, 1 - ((dy + 3) * (dy + 3)) / 81)));
      p.hline(CX - half, CY + dy, half * 2 + 1, dy === -4 ? "#efe3c8" : dy === -11 ? OUT : v.hat[0]);
    }
    for (let x = CX - 8; x <= CX + 8; x += 2) p.vline(x, CY - 9, 4, v.hat[1]);
    p.ellipse(CX + (side ? -2 : 0), CY - 12, 2, 1, "#f4ecdc");
  }
}

function headFront(p: Px, v: V, eyes: "open" | "down") {
  p.ellipse(CX, CY, 10, 9, OUT);
  p.ellipse(CX, CY, 9, 8, SKIN);
  p.hline(CX - 5, CY + 7, 11, SKIN_S);
  hairCap(p, v, 9);
  // 앞머리 끝 지그재그
  for (let x = CX - 9; x <= CX + 9; x++) {
    const k = (x - CX + 20) % 4;
    const len = k === 0 ? 3 : k === 3 ? 2 : 1;
    p.vline(x, CY - 1, len, v.hair[0]);
    p.px(x, CY - 1 + len, v.hair[1]);
  }
  // 옆머리 (단발은 길게)
  const side = v.style === "bob" ? 8 : 4;
  p.rect(CX - 10, CY - 2, 2, side, v.hair[0]);
  p.rect(CX + 9, CY - 2, 2, side, v.hair[0]);
  p.vline(CX - 8, CY, side - 2, v.hair[1]);
  p.vline(CX + 8, CY, side - 2, v.hair[1]);
  if (v.style === "bob") {
    p.px(CX - 10, CY - 2 + side, OUT);
    p.px(CX + 10, CY - 2 + side, OUT);
  }
  // 윤기
  p.hline(CX - 5, CY - 7, 4, v.hair[2]);
  p.hline(CX - 6, CY - 6, 2, v.hair[2]);
  // 눈
  if (eyes === "open") {
    for (const ex of [CX - 5, CX + 3]) {
      p.rect(ex, CY + 1, 2, 3, OUT);
      p.px(ex, CY + 1, "#ffffff");
    }
  } else {
    for (const ex of [CX - 6, CX + 3]) {
      p.px(ex, CY + 3, OUT);
      p.hline(ex + 1, CY + 4, 2, OUT);
      p.px(ex + 3, CY + 3, OUT);
    }
  }
  p.hline(CX - 8, CY + 5, 2, BLUSH);
  p.hline(CX + 7, CY + 5, 2, BLUSH);
  p.hline(CX - 1, CY + 6, 2, MOUTH);
  extras(p, v, false);
}

function headBack(p: Px, v: V) {
  p.ellipse(CX, CY, 10, 9, OUT);
  p.ellipse(CX, CY, 9, 8, v.hair[0]);
  const low = v.style === "bob" ? 9 : 6;
  p.rect(CX - 9, CY + 2, 19, low - 2, v.hair[0]);
  p.hline(CX - 8, CY + low, 17, OUT);
  p.hline(CX - 5, CY - 6, 5, v.hair[2]);
  for (const dx of [-5, -1, 3, 7]) p.vline(CX + dx, CY - 1, 7, v.hair[1]);
  extras(p, v, false);
}

function headSide(p: Px, v: V) {
  p.ellipse(CX, CY, 10, 9, OUT);
  p.ellipse(CX, CY, 9, 8, SKIN);
  p.hline(CX - 2, CY + 7, 9, SKIN_S);
  hairCap(p, v, 9);
  // 뒤쪽(왼쪽) 머리: 단발은 턱까지
  const low = v.style === "bob" ? 7 : 3;
  for (let y = CY - 1; y <= CY + low; y++) {
    const half = Math.round(9 * Math.sqrt(Math.max(0, 1 - ((y - CY) * (y - CY)) / 81)));
    p.hline(CX - half, y, half + 2, v.hair[0]);
  }
  p.vline(CX + 1, CY, low, v.hair[1]);
  // 앞머리 (오른쪽 위)
  for (let x = CX + 2; x <= CX + 9; x++) p.vline(x, CY - 1, (x % 3) + 1, v.hair[0]);
  p.hline(CX - 4, CY - 7, 4, v.hair[2]);
  // 눈 하나 + 볼
  p.rect(CX + 5, CY + 1, 2, 3, OUT);
  p.px(CX + 5, CY + 1, "#ffffff");
  p.hline(CX + 6, CY + 5, 2, BLUSH);
  p.px(CX + 8, CY + 6, MOUTH);
  extras(p, v, true);
}

function torso(p: Px, v: V, rows: number, collar: boolean, narrow = false) {
  const w = narrow ? 13 : 17;
  const x0 = CX - Math.floor(w / 2);
  const y0 = CY + 9;
  p.rect(x0, y0, w, rows, OUT);
  p.rect(x0 + 1, y0, w - 2, rows - 1, v.cloth[0]);
  p.rect(x0 + 1, y0, 3, rows - 1, v.cloth[1]);
  if (collar) {
    const cx = narrow ? CX + 3 : CX - 2;
    p.rect(cx, y0, 5, 2, v.collar);
    p.hline(cx + 1, y0 + 2, 3, v.collar);
  }
}

function legs(p: Px, frame: HdFrame, side: boolean) {
  const y = CY + 17;
  if (side) {
    if (frame === 1) {
      p.rect(CX - 5, y, 4, 2, PANTS);
      p.rect(CX + 2, y, 4, 2, PANTS);
      p.rect(CX - 6, y + 2, 5, 2, SHOES);
      p.rect(CX + 2, y + 2, 5, 2, SHOES);
    } else {
      p.rect(CX - 2, y, 5, 2, PANTS);
      p.rect(CX - 2, y + 2, 6, 2, SHOES);
    }
    return;
  }
  const L = frame === 1 ? -1 : 0;
  const R = frame === 2 ? -1 : 0;
  p.rect(CX - 5, y, 4, 2 + L, PANTS);
  p.rect(CX + 2, y, 4, 2 + R, PANTS);
  p.rect(CX - 6, y + 2 + L, 5, 2, SHOES);
  p.rect(CX + 2, y + 2 + R, 5, 2, SHOES);
}

function arms(p: Px, v: V, frame: HdFrame) {
  const y = CY + 10;
  const l = frame === 1 ? -1 : 0;
  const r = frame === 2 ? -1 : 0;
  p.rect(CX - 10, y + l, 2, 5, v.cloth[1]);
  p.rect(CX + 9, y + r, 2, 5, v.cloth[0]);
  p.rect(CX - 10, y + 5 + l, 2, 2, SKIN);
  p.rect(CX + 9, y + 5 + r, 2, 2, SKIN);
}

function draw(v: V, pose: HdPose, frame: HdFrame): HTMLCanvasElement {
  const c = canvas(CW, pose === "sit" || pose === "sitBack" ? SIT_H : CH);
  const p = new Px(c.getContext("2d")!);
  switch (pose) {
    case "front":
      torso(p, v, 9, true);
      arms(p, v, frame);
      legs(p, frame, false);
      headFront(p, v, "open");
      break;
    case "back":
      torso(p, v, 9, false);
      arms(p, v, frame);
      legs(p, frame, false);
      headBack(p, v);
      break;
    case "side":
      torso(p, v, 9, true, true);
      p.rect(CX - 1 + (frame === 1 ? 1 : 0), CY + 10, 3, 5, v.cloth[1]);
      p.rect(CX - 1 + (frame === 1 ? 1 : 0), CY + 15, 3, 2, SKIN);
      legs(p, frame, true);
      headSide(p, v);
      break;
    case "sit":
      torso(p, v, 7, true);
      headFront(p, v, "down");
      break;
    case "sitBack":
      torso(p, v, 7, false);
      headBack(p, v);
      break;
  }
  return c;
}

const cache = new Map<string, HTMLCanvasElement>();
export function hdMinimi(v: V, pose: HdPose, flip = false, frame: HdFrame = 0): HTMLCanvasElement {
  const key = `${v.id}:${pose}:${frame}:${flip}`;
  let c = cache.get(key);
  if (!c) {
    c = draw(v, pose, frame);
    if (flip) {
      const f = canvas(c.width, c.height);
      const ctx = f.getContext("2d")!;
      ctx.translate(c.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(c, 0, 0);
      c = f;
    }
    cache.set(key, c);
  }
  return c;
}

/** 책상 위에 펼친 책 + 두 손 (22x8) */
const bookCache = new Map<string, HTMLCanvasElement>();
export function hdOpenBook(v: V): HTMLCanvasElement {
  let c = bookCache.get(v.id);
  if (c) return c;
  c = canvas(24, 8);
  const p = new Px(c.getContext("2d")!);
  p.rect(2, 0, 20, 7, OUT);
  p.rect(3, 1, 8, 5, "#fbf3e2");
  p.rect(13, 1, 8, 5, "#fbf3e2");
  p.hline(4, 3, 5, "#e4d6bc");
  p.hline(14, 3, 5, "#e4d6bc");
  p.rect(2, 6, 20, 2, v.bookCover);
  p.rect(0, 2, 3, 3, SKIN);
  p.rect(21, 2, 3, 3, SKIN);
  bookCache.set(v.id, c);
  return c;
}
