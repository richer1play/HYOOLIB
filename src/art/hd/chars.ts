// HD 미니미 (26x32). 머리 6종(단발·똥머리·비니·짧은 머리·긴 머리·머리띠) × 자세 5종 × 걸음 3프레임.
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

/** 머리 모양별 옆머리 길이: 앞모습 옆머리, 뒷모습 아래 끝, 옆모습 뒷머리 */
const FRONT_SIDE: Record<string, number> = { bob: 8, long: 13, short: 2 };
const BACK_LOW: Record<string, number> = { bob: 9, long: 14, short: 4 };
const SIDE_LOW: Record<string, number> = { bob: 7, long: 12, short: 1 };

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
    // 뜨개 몸통 + 접은 단(그림자색, 줄무늬) + 옆·아래 외곽선. 예전엔 접은 단이 크림색이라
    // 열람증 바탕색과 같아져 모자와 머리 사이가 비어 보였다.
    for (let dy = -11; dy <= -4; dy++) {
      const half = Math.round(11 * Math.sqrt(Math.max(0, 1 - ((dy + 3) * (dy + 3)) / 81)));
      const y = CY + dy;
      if (dy === -11) {
        p.hline(CX - half, y, half * 2 + 1, OUT);
        continue;
      }
      p.hline(CX - half, y, half * 2 + 1, dy >= -5 ? v.hat[1] : v.hat[0]);
      p.px(CX - half, y, OUT);
      p.px(CX + half, y, OUT);
    }
    for (let x = CX - 8; x <= CX + 8; x += 2) p.vline(x, CY - 9, 3, v.hat[1]);
    for (let x = CX - 9; x <= CX + 9; x += 2) p.vline(x, CY - 5, 2, v.hat[0]);
    p.hline(CX - 10, CY - 3, 21, OUT);
    // 방울: 외곽선 + 모자 그림자색 + 작은 하이라이트 (밝은 바탕에서도 보이게)
    const bx = CX + (side ? -2 : 0);
    p.hline(bx - 1, CY - 12, 3, OUT);
    p.px(bx - 2, CY - 11, OUT);
    p.px(bx + 2, CY - 11, OUT);
    p.hline(bx - 1, CY - 11, 3, v.hat[1]);
    p.px(bx - 1, CY - 12, v.hat[0]);
  }
  if (v.style === "band" && v.hat) {
    // 머리띠: 정수리를 가로지르는 띠 + 리본 (앞에서 오른쪽, 뒤·옆에서는 반대쪽)
    for (const [dy, c] of [[-6, v.hat[0]], [-5, v.hat[1]]] as const) {
      const half = Math.round(10 * Math.sqrt(Math.max(0, 1 - (dy * dy) / 90)));
      p.hline(CX - half + 1, CY + dy, half * 2 - 1, c);
    }
    // 리본 (7x4): 양쪽 고리 + 가운데 매듭
    const rx = side ? CX - 5 : CX + 5;
    const ry = CY - 10;
    const BOW = ["oo...oo", "occkcco", "ocokoco", "oo...oo"];
    BOW.forEach((row, r) =>
      [...row].forEach((ch, i) => ch !== "." && p.px(rx - 3 + i, ry + r, ch === "o" ? OUT : ch === "k" ? v.hat![1] : v.hat![0])),
    );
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
    // 짧은 머리는 앞머리도 짧게
    const len = v.style === "short" ? (k === 0 ? 2 : 1) : k === 0 ? 3 : k === 3 ? 2 : 1;
    p.vline(x, CY - 1, len, v.hair[0]);
    p.px(x, CY - 1 + len, v.hair[1]);
  }
  // 옆머리 (단발은 턱까지, 긴 머리는 어깨 아래까지, 짧은 머리는 귀 위까지)
  const side = FRONT_SIDE[v.style] ?? 4;
  p.rect(CX - 10, CY - 2, 2, side, v.hair[0]);
  p.rect(CX + 9, CY - 2, 2, side, v.hair[0]);
  if (side > 2) {
    p.vline(CX - 8, CY, side - 2, v.hair[1]);
    p.vline(CX + 8, CY, side - 2, v.hair[1]);
  }
  if (v.style === "long") {
    // 어깨 위로 흘러내린 머리: 바깥쪽 한 줄 더 + 외곽선
    p.rect(CX - 11, CY + 3, 1, side - 5, v.hair[0]);
    p.rect(CX + 11, CY + 3, 1, side - 5, v.hair[0]);
    p.vline(CX - 12, CY + 3, side - 5, OUT);
    p.vline(CX + 12, CY + 3, side - 5, OUT);
    p.vline(CX - 10, CY + 4, side - 7, v.hair[2]);
  }
  if (v.style === "bob" || v.style === "long") {
    p.hline(CX - (v.style === "long" ? 11 : 10), CY - 2 + side, v.style === "long" ? 3 : 1, OUT);
    p.hline(CX + 9, CY - 2 + side, v.style === "long" ? 3 : 2, OUT);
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
  const low = BACK_LOW[v.style] ?? 6;
  p.rect(CX - 9, CY + 2, 19, low - 2, v.hair[0]);
  if (v.style === "long") {
    p.vline(CX - 10, CY + 2, low - 2, OUT);
    p.vline(CX + 10, CY + 2, low - 2, OUT);
  }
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
  // 뒤쪽(왼쪽) 머리: 단발은 턱까지, 긴 머리는 어깨 아래까지
  const low = SIDE_LOW[v.style] ?? 3;
  for (let y = CY - 1; y <= CY + low; y++) {
    const half = Math.round(9 * Math.sqrt(Math.max(0, 1 - ((y - CY) * (y - CY)) / 81)));
    p.hline(CX - half, y, half + 2, v.hair[0]);
  }
  p.vline(CX + 1, CY, Math.min(low, 7), v.hair[1]);
  if (v.style === "long") {
    // 등 뒤로 흘러내린 머리 (머리 둥근 선 아래로 넓게 이어서)
    for (let y = CY + 6; y <= CY + low; y++) p.hline(CX - 8, y, 9, v.hair[0]);
    p.vline(CX - 9, CY + 6, low - 5, OUT);
    p.hline(CX - 8, CY + low + 1, 9, OUT);
    p.vline(CX - 5, CY + 7, low - 7, v.hair[1]);
  }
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
