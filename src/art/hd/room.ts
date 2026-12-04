// HD 열람실 (480x288). 배치는 shared/layout.ts(320x192)를 1.5배 해서 쓴다.
// 밤 조명: 장면을 다 그린 뒤 "어둡게 덮는 지도(곱하기)" + "빛 지도(더하기)" 를 얹는다 (시간대별로 한 번만 계산).

import { Px, rng, canvas, A, ART_W, ART_H, READ_ART_W } from "./px";
import { loungeBackgroundHD, partitionHD, LOUNGE_LIGHTS, FIRE } from "./lounge";
import { TABLES, PROPS } from "../../shared/layout";
import { singan, hyuGlyph } from "../room";
import type { TimeOfDay } from "../sky";

export const K = {
  outline: "#4a2e2e",
  wall: "#d6c19c",
  wallShade: "#c6ae86",
  beam: "#3e2619",
  beam2: "#5a3826",
  woodD: "#2e1a12",
  wood: "#4e2f1f",
  woodM: "#6a4029",
  woodL: "#8a5636",
  woodH: "#a86c44",
  shelfBack: "#22140f",
  floor1: "#a5774d",
  floor2: "#98693f",
  floor3: "#b2845a",
  floorLine: "#7a5232",
  rug: "#3e6a4c",
  rugD: "#2c4e38",
  rugP: "#d8c59a",
  brass: "#d4a84c",
  brassD: "#9a7430",
  lampG: "#2e6a46",
  lampGL: "#4e8e62",
  curtain: "#9a3c36",
  curtainD: "#7a2e2a",
  pot: "#b8683c",
  potD: "#8e4c2a",
  leaf: "#3f7a4e",
  leafD: "#2c5e3a",
  leafL: "#6aa070",
  cushion: "#a8423a",
};

const BOOKS = ["#9c3c34", "#3f6e52", "#36557f", "#c99a3c", "#d9ccb0", "#6e4a76", "#b0643c", "#2f4f4a", "#8c3a3a", "#5d7ea0", "#7a6046", "#c07a80"];

/** 창문 (HD 좌표) */
export const WIN = { x: 201, y: 15, w: 78, h: 69 };

function archTest(x: number, y: number, w: number, h: number) {
  const r = w / 2;
  const cx = x + r;
  return (px: number, py: number, inset: number) => {
    if (py < y + r) return Math.hypot(px - cx + 0.5, py - (y + r) + 0.5) <= r - inset;
    return px >= x + inset && px < x + w - inset && py < y + h - inset;
  };
}

/** 창유리 모양 (하늘을 이 모양으로 잘라 붙임) */
export function windowMaskHD(): HTMLCanvasElement {
  const c = canvas(WIN.w, WIN.h);
  const p = new Px(c.getContext("2d")!);
  const inside = archTest(0, 0, WIN.w, WIN.h);
  for (let y = 0; y < WIN.h; y++) for (let x = 0; x < WIN.w; x++) if (inside(x, y, 4)) p.px(x, y, "#000");
  return c;
}

/** 창틀·창살·창턱 소품 (하늘 위에 덮음) */
export function windowOverlayHD(): HTMLCanvasElement {
  const c = canvas(ART_W, ART_H);
  const p = new Px(c.getContext("2d")!);
  const { x, y, w, h } = WIN;
  const inside = archTest(x, y, w, h);
  for (let py = y; py < y + h; py++)
    for (let px = x; px < x + w; px++) {
      if (!inside(px, py, 0) || inside(px, py, 4)) continue;
      p.px(px, py, inside(px, py, 2) ? K.woodM : K.woodD);
    }
  const cx = x + w / 2;
  p.rect(cx - 1, y + 4, 3, h - 8, K.woodM);
  p.vline(cx - 1, y + 4, h - 8, K.woodL);
  p.rect(x + 4, y + 45, w - 8, 3, K.woodM);
  p.hline(x + 4, y + 45, w - 8, K.woodL);
  // 창턱
  p.rect(x - 5, y + h - 2, w + 10, 6, K.woodL);
  p.hline(x - 5, y + h - 2, w + 10, K.woodH);
  p.hline(x - 5, y + h + 4, w + 10, K.woodD);
  // 화분
  p.rect(x + 8, y + h - 10, 10, 8, K.pot);
  p.hline(x + 8, y + h - 10, 10, K.potD);
  p.ellipse(x + 13, y + h - 15, 7, 5, K.leaf);
  p.px(x + 10, y + h - 18, K.leafL);
  p.px(x + 15, y + h - 17, K.leafL);
  p.px(x + 12, y + h - 13, K.leafD);
  // 촛불
  p.rect(x + w - 17, y + h - 9, 4, 7, "#f4ecdc");
  p.px(x + w - 16, y + h - 10, "#f0a040");
  p.px(x + w - 16, y + h - 11, "#ffd070");
  return c;
}

function curtain(p: Px, x: number, y: number, h: number, flip: boolean) {
  for (let i = 0; i < 11; i++) {
    const len = h - (flip ? i : 10 - i) * 2;
    p.vline(flip ? x + 10 - i : x + i, y, len, i % 4 === 3 ? K.curtainD : K.curtain);
  }
  p.rect(x - 1, y + h - 26, 13, 3, K.brass);
}

export function bookshelfHD(p: Px, x: number, y: number, w: number, h: number, seed: number) {
  const r = rng(seed);
  p.rect(x - 2, y - 3, w + 4, 5, K.woodM);
  p.hline(x - 2, y - 3, w + 4, K.woodH);
  p.rect(x, y + 2, w, h - 2, K.woodD);
  p.rect(x + 4, y + 4, w - 8, h - 6, K.shelfBack);
  p.rect(x, y + 2, 4, h - 2, K.wood);
  p.vline(x + 1, y + 2, h - 2, K.woodL);
  p.rect(x + w - 4, y + 2, 4, h - 2, K.wood);
  const mid = x + Math.floor(w / 2) - 1;
  p.rect(mid, y + 2, 3, h - 2, K.wood);
  const rowH = 29;
  let plants = 0;
  for (let ry = y + 4; ry + rowH <= y + h; ry += rowH) {
    p.rect(x + 4, ry + rowH - 3, w - 8, 3, K.woodM);
    p.hline(x + 4, ry + rowH - 3, w - 8, K.woodH);
    for (const [b0, b1] of [
      [x + 5, mid - 1],
      [mid + 4, x + w - 5],
    ]) {
      let bx = b0;
      while (bx < b1 - 2) {
        const t = r();
        if (t < 0.04) {
          bx += 4;
          continue;
        }
        if (t < 0.07 && plants < 2 && bx + 11 < b1) {
          plants++;
          p.rect(bx + 1, ry + rowH - 10, 8, 7, K.pot);
          p.hline(bx + 1, ry + rowH - 10, 8, K.potD);
          p.ellipse(bx + 5, ry + rowH - 14, 5, 4, K.leaf);
          p.px(bx + 3, ry + rowH - 16, K.leafL);
          bx += 11;
          continue;
        }
        const bw = 3 + Math.floor(r() * 3);
        const bh = 16 + Math.floor(r() * 8);
        if (bx + bw > b1) break;
        const top = ry + rowH - 3 - bh;
        if (t > 0.95 && bx + bh < b1) {
          for (let k = 0; k < 3; k++) {
            p.rect(bx, ry + rowH - 7 - k * 4, bh - 2, 4, BOOKS[Math.floor(r() * BOOKS.length)]);
            p.hline(bx, ry + rowH - 7 - k * 4, bh - 2, "rgba(255,255,255,0.18)");
          }
          bx += bh;
          continue;
        }
        p.rect(bx, top, bw, bh, BOOKS[Math.floor(r() * BOOKS.length)]);
        p.vline(bx + bw - 1, top, bh, "rgba(0,0,0,0.3)");
        p.hline(bx, top + 3, bw - 1, "rgba(255,230,160,0.45)");
        if (bh > 19) p.hline(bx, top + bh - 4, bw - 1, "rgba(255,230,160,0.3)");
        bx += bw;
      }
    }
  }
}

// ── 빛 번짐 (입체감 2단계): 불빛 둘레의 작은 빛무리. 밤에 가장 진하고 낮엔 옅다 ──
export const BLOOM: Record<TimeOfDay, number> = { night: 1, dawn: 0.55, sunset: 0.6, day: 0.3 };

const hexRgb = (h: string): [number, number, number] => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];
const haloCache = new Map<string, HTMLCanvasElement>();
/** 작은 빛무리 조각 (색·크기·세기마다 한 번만 만들어 두고 붙여 쓴다) */
function halo(rgb: [number, number, number], r: number, strength: number, squash = 1): HTMLCanvasElement {
  const key = `${rgb}:${r}:${strength.toFixed(3)}:${squash}`;
  let c = haloCache.get(key);
  if (!c) {
    const ry = Math.ceil(r * squash);
    c = canvas(r * 2 + 1, ry * 2 + 1);
    new Px(c.getContext("2d")!).light(r, ry, r, rgb, strength, squash);
    haloCache.set(key, c);
  }
  return c;
}
/** 빛무리들을 더하기로 얹기 ([조각, 가운데 x, 가운데 y]) */
function addHalos(p: Px, list: [HTMLCanvasElement, number, number][]) {
  if (!list.length) return;
  const ctx = p.ctx;
  const prev = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = "lighter";
  for (const [h, cx, cy] of list) ctx.drawImage(h, Math.round(cx - h.width / 2), Math.round(cy - h.height / 2));
  ctx.globalCompositeOperation = prev;
}

// 가랜드 (크리스마스): 늘어지는 높이
const swagY = (x: number) => 8 + Math.round(4 * Math.sin((Math.PI * (x % 60)) / 60));
const BULBS = ["#ff6a6a", "#ffd75a", "#7ee08a", "#7ac0ff"];

function garland(p: Px) {
  for (let x = 0; x < ART_W; x++) {
    const y = swagY(x);
    p.px(x, y, "#2a5e3c");
    p.px(x, y + 1, x % 3 === 0 ? "#3f7a4e" : "#2a5e3c");
    p.px(x, y + 2, "#1c4229");
    if (x % 4 === 0) p.px(x, y - 1, "#3f7a4e");
  }
  for (let x = 0; x <= ART_W; x += 60) {
    p.rect(x - 3, 7, 3, 3, "#c03a3a");
    p.rect(x + 1, 7, 3, 3, "#c03a3a");
    p.px(x, 8, "#8e2a2a");
    p.px(x - 1, 10, "#c03a3a");
    p.px(x + 1, 10, "#c03a3a");
  }
}

/** 반짝이는 가랜드 전구 (빛 덮은 뒤에 그림). bloom: 빛 번짐 세기 (BLOOM, 0 이면 없음) */
export function garlandLightsHD(p: Px, tMs: number, bloom = 0) {
  const step = Math.floor(tMs / 700);
  const on: [number, number, string][] = [];
  for (let i = 0, x = 6; x < ART_W; i++, x += 12) {
    if ((i + step) % 4 === 0) continue;
    const c = BULBS[i % BULBS.length];
    p.rect(x, swagY(x) + 3, 2, 2, c);
    on.push([x, swagY(x) + 3, c]);
  }
  if (bloom) addHalos(p, on.map(([x, y, c]) => [halo(hexRgb(c), 5, 0.3 * bloom), x + 1, y + 1]));
}

/** 움직이지 않는 배경: 벽, 서가, 커튼, 명패, 바닥, 러그, 매트 (창틀은 windowOverlayHD) */
export function drawBackgroundHD(p: Px, opts: { xmas?: boolean } = {}) {
  const r = rng(5);
  const RW = READ_ART_W;
  // 벽
  p.rect(0, 0, RW, 108, K.wall);
  for (let x = 0; x < RW; x += 10) p.dither(x, 10, 2, 76, K.wall, K.wallShade, 0.5);
  p.rect(0, 0, RW, 9, K.beam);
  p.hline(0, 9, RW, K.beam2);
  // 징두리
  p.rect(0, 84, RW, 24, K.woodL);
  p.hline(0, 84, RW, K.woodH);
  for (let x = 6; x < RW; x += 30) {
    p.rect(x, 89, 22, 14, K.woodM);
    p.rect(x + 1, 90, 20, 12, K.woodL);
  }
  p.rect(0, 105, RW, 3, K.beam);
  bookshelfHD(p, 9, 12, 174, 96, 3);
  bookshelfHD(p, 297, 12, 174, 96, 9);
  curtain(p, 188, 12, 80, false);
  curtain(p, 281, 12, 80, true);
  // 창유리 자리(밤하늘 기본값; 실제로는 scene 이 하늘을 덮어 그림)
  p.rect(WIN.x + 4, WIN.y + 4, WIN.w - 8, WIN.h - 8, "#1a2342");
  // "휴" 명패
  p.rect(228, 89, 24, 15, K.brassD);
  p.rect(229, 90, 22, 13, K.brass);
  p.hline(229, 90, 22, "#f0d080");
  p.blit(hyuGlyph(), 236, 93);
  // 바닥 (뒤로 갈수록 판이 좁아짐)
  let y = 108;
  for (let row = 0; y < ART_H; row++) {
    const hgt = 7 + Math.floor(row * 0.5);
    p.rect(0, y, RW, hgt, row % 2 ? K.floor1 : K.floor2);
    p.hline(0, y, RW, K.floorLine);
    p.hline(0, y + 1, RW, K.floor3);
    const off = (row * 37) % 60;
    for (let x = off; x < RW; x += 60) p.vline(x, y, hgt, K.floorLine);
    for (let k = 0; k < 10; k++) p.hline(Math.floor(r() * RW), y + 2 + Math.floor(r() * Math.max(1, hgt - 3)), 3 + Math.floor(r() * 5), "rgba(90,55,30,0.3)");
    y += hgt;
  }
  p.rect(0, 108, RW, 3, "rgba(20,10,5,0.3)");
  // 러그
  const rx = A(96);
  const ry = A(140);
  const rw = A(128);
  const rh = A(34);
  p.rect(rx, ry, rw, rh, K.rugD);
  p.rect(rx + 3, ry + 3, rw - 6, rh - 6, K.rug);
  p.hline(rx + 7, ry + 7, rw - 14, K.rugP);
  p.hline(rx + 7, ry + rh - 8, rw - 14, K.rugP);
  for (let x = rx + 20; x < rx + rw - 14; x += 22) {
    p.px(x, ry + rh / 2 - 3, K.rugP);
    p.hline(x - 1, ry + rh / 2 - 2, 3, K.rugP);
    p.hline(x - 3, ry + rh / 2 - 1, 7, K.rugP);
    p.hline(x - 1, ry + rh / 2, 3, K.rugP);
    p.px(x, ry + rh / 2 + 1, K.rugP);
  }
  for (let x = rx + 2; x < rx + rw; x += 4) {
    p.px(x, ry - 1, K.rugP);
    p.px(x, ry + rh, K.rugP);
  }
  // 입구 매트
  p.rect(210, 276, 60, 12, K.cushion);
  p.rect(212, 278, 56, 10, "#c05a50");
  // 바닥 그림자 (입체감 3단계): 벽 밑 그늘 + 가구 밑 부드러운 그림자 (가구는 이 위에 그려짐)
  p.wallBaseShade(0, RW);
  for (const t of TABLES) p.softShadow(A(t.x) + A(t.w) / 2, A(t.y) + 33, A(t.w) / 2 + 8, 8);
  p.softShadow(A(PROPS.stand.x) + 39, A(PROPS.stand.y) + 62, 46, 7);
  p.softShadow(A(PROPS.music.x) + 33, A(PROPS.music.y) + 41, 40, 6);
  p.softShadow(A(PROPS.plantL.x) + 10, A(PROPS.plantL.y) + 40, 15, 4);
  if (opts.xmas) p.softShadow(TREE.cx, TREE.base, 26, 5);
  else p.softShadow(A(PROPS.plantR.x) + 10, A(PROPS.plantR.y) + 40, 15, 4);
  p.softShadow(A(PROPS.donate.x) + 11, A(PROPS.donate.y) + 22, 15, 3);
  // 라운지와 칸막이 벽
  loungeBackgroundHD(p, !!opts.xmas);
  partitionHD(p);
  if (opts.xmas) garland(p);
}

// ── 가구 ────────────────────────────────────────────

/** 책상 상판·다리 (t 는 논리 좌표) */
export function tableHD(p: Px, t: { x: number; y: number; w: number }) {
  const x = A(t.x);
  const y = A(t.y);
  const w = A(t.w);
  p.rect(x + 3, y + 30, w - 6, 4, "rgba(30,15,8,0.25)");
  p.rect(x + 4, y + 18, 5, 13, K.woodD);
  p.rect(x + w - 9, y + 18, 5, 13, K.woodD);
  p.rect(x, y, w, 13, K.woodL);
  p.hline(x, y, w, K.woodH);
  p.hline(x + 1, y + 1, w - 2, K.woodH);
  for (let gx = x + 12; gx < x + w - 8; gx += 24) p.hline(gx, y + 6, 9, K.woodM);
  p.rect(x, y + 13, w, 6, K.wood);
  p.hline(x, y + 18, w, K.woodD);
}

/** 초록 갓 스탠드 (cx, 바닥 y: HD 좌표) */
export function lampHD(p: Px, cx: number, baseY: number) {
  p.rect(cx - 6, baseY - 2, 13, 3, K.brassD);
  p.rect(cx - 4, baseY - 4, 9, 2, K.brass);
  p.vline(cx, baseY - 14, 11, K.brass);
  p.rect(cx - 10, baseY - 20, 21, 6, K.lampG);
  p.hline(cx - 8, baseY - 21, 17, K.lampG);
  p.hline(cx - 9, baseY - 19, 19, K.lampGL);
}

/** 스탠드 전구 줄 (빛 덮은 뒤에 다시 밝게) */
export function lampBulbHD(p: Px, cx: number, baseY: number) {
  p.hline(cx - 10, baseY - 15, 21, "#fff4c8");
}

const chairCache: Record<string, HTMLCanvasElement> = {};
function chair(kind: "back" | "front" | "over"): HTMLCanvasElement {
  if (chairCache[kind]) return chairCache[kind];
  const c = canvas(20, kind === "front" ? 18 : 13);
  const p = new Px(c.getContext("2d")!);
  // 등받이
  p.rect(0, 0, 20, 4, K.woodD);
  p.rect(1, 1, 18, 2, K.woodL);
  for (const sx of [2, 7, 12, 17]) p.rect(sx, 4, 2, kind === "front" ? 5 : 9, K.wood);
  if (kind === "front") {
    p.rect(0, 9, 20, 5, K.woodD);
    p.rect(1, 9, 18, 3, K.cushion);
    p.hline(1, 9, 18, "#c96a5e");
    p.rect(1, 14, 2, 4, K.woodD);
    p.rect(17, 14, 2, 4, K.woodD);
  } else {
    p.rect(0, 12, 20, 1, K.woodD);
  }
  chairCache[kind] = c;
  return c;
}
/** 빈 의자 (북쪽, 책상 위로 등받이만 보임) */
export const chairBackHD = () => chair("back");
/** 빈 의자 (남쪽, 앉는 면까지) */
export const chairFrontHD = () => chair("front");
/** 남쪽에 앉은 사람의 허리를 가리는 등받이 */
export const chairOverHD = () => chair("over");

/** 신간 매대 (x,y: 논리 좌표 PROPS.stand). 누르면 신간·베스트·스테디 + 광고 자리 */
export function standHD(p: Px) {
  const x = A(PROPS.stand.x);
  const y = A(PROPS.stand.y);
  const w = 78;
  p.rect(x + 3, y + 60, w - 6, 4, "rgba(30,15,8,0.25)");
  p.rect(x + 4, y + 44, 4, 17, K.woodD);
  p.rect(x + w - 8, y + 44, 4, 17, K.woodD);
  // 간판
  p.rect(x + 18, y - 17, w - 36, 14, K.woodD);
  p.rect(x + 19, y - 16, w - 38, 12, "#f6ecd6");
  p.blit(singan(), x + w / 2 - 8, y - 14);
  p.vline(x + 22, y - 3, 4, K.woodD);
  p.vline(x + w - 23, y - 3, 4, K.woodD);
  const covers = ["#e7a6a6", "#4a6a9c", "#d9a94a", "#5e8c6a", "#8a5a8c", "#c97a4a"];
  for (let tier = 0; tier < 2; tier++) {
    const ty = y + tier * 22;
    p.rect(x, ty + 18, w, 4, K.woodM);
    p.hline(x, ty + 18, w, K.woodH);
    for (let i = 0; i < 4; i++) {
      const bx = x + 4 + i * 18;
      const col = covers[(i + tier * 2) % covers.length];
      p.rect(bx, ty, 15, 18, K.outline);
      p.rect(bx + 1, ty + 1, 13, 17, col);
      p.hline(bx + 3, ty + 4, 9, "rgba(255,255,255,0.7)");
      p.hline(bx + 3, ty + 7, 6, "rgba(255,255,255,0.5)");
      p.rect(bx + 4, ty + 10, 7, 5, "rgba(0,0,0,0.18)");
    }
  }
}

/** 음악 코너: 낮은 장 + 턴테이블 */
export function musicHD(p: Px) {
  const x = A(PROPS.music.x);
  const y = A(PROPS.music.y);
  const w = 66;
  p.rect(x + 2, y + 39, w - 4, 4, "rgba(30,15,8,0.25)");
  p.rect(x, y + 12, w, 28, K.wood);
  p.hline(x, y + 12, w, K.woodH);
  p.rect(x + 4, y + 17, 27, 19, K.woodD);
  p.rect(x + 35, y + 17, 27, 19, K.woodD);
  ["#d9a94a", "#4a6a9c", "#b4544a", "#e6dcc8", "#5e8c6a", "#8a5a8c"].forEach((col, i) => p.rect(x + 6 + i * 4, y + 18, 3, 17, col));
  p.rect(x + 46, y + 26, 2, 2, K.brass);
  p.rect(x + 50, y + 26, 2, 2, K.brass);
  p.rect(x + 9, y, 39, 12, "#5a4a52");
  p.hline(x + 9, y, 39, "#7a6a72");
  p.ellipse(x + 23, y + 6, 10, 4, "#2a2228");
  p.hline(x + 15, y + 5, 16, "#3a3238");
  p.rect(x + 21, y + 5, 5, 2, "#d9604a");
  p.vline(x + 41, y + 2, 6, "#c0c0c8");
  p.hline(x + 32, y + 7, 9, "#c0c0c8");
}

/** 턴테이블이 도는 반짝임 */
export function turntableSpinHD(p: Px, tMs: number) {
  const x = A(PROPS.music.x);
  const y = A(PROPS.music.y);
  const a = (tMs / 1000) * Math.PI * 2 * 0.55;
  p.px(Math.round(x + 23 + Math.cos(a) * 8), Math.round(y + 6 + Math.sin(a) * 3), "#e0e0e8");
}

export function plantHD(p: Px, x: number, y: number) {
  p.ellipse(x + 10, y + 40, 9, 2, "rgba(30,15,8,0.25)");
  p.rect(x + 3, y + 27, 14, 13, K.pot);
  p.hline(x + 2, y + 27, 16, K.potD);
  p.rect(x + 4, y + 38, 12, 2, K.potD);
  const leaves: [number, number, number, number, string][] = [
    [8, 0, 5, 9, K.leaf], [2, 6, 7, 8, K.leafD], [12, 5, 7, 8, K.leaf], [0, 14, 8, 7, K.leaf],
    [12, 13, 8, 8, K.leafD], [5, 10, 9, 9, K.leaf], [4, 19, 12, 8, K.leafD],
  ];
  for (const [lx, ly, lw, lh, c] of leaves) p.ellipse(x + lx + lw / 2, y + ly + lh / 2, lw / 2, lh / 2, c);
  p.px(x + 9, y + 3, K.leafL);
  p.px(x + 4, y + 9, K.leafL);
  p.px(x + 15, y + 8, K.leafL);
}

/** 크리스마스 트리 (몸통만; 전구는 treeLightsHD).
    책상 끝(284)과 트리 사이에 한 사람 지나갈 틈을 두려고 칸막이 쪽으로 붙이고, 선물은 트리 아래에 모았다 (world.ts 막는 칸과 같이) */
const TREE = { cx: A(305), base: A(104) };
export function treeHD(p: Px) {
  const { cx, base } = TREE;
  p.ellipse(cx, base, 16, 3, "rgba(30,15,8,0.3)");
  p.rect(cx - 6, base - 10, 12, 10, "#9a3a32");
  p.hline(cx - 6, base - 7, 12, K.brass);
  for (const [top, hgt, wid] of [
    [base - 74, 22, 16],
    [base - 58, 24, 26],
    [base - 40, 30, 38],
  ] as const) {
    for (let i = 0; i < hgt; i++) {
      const half = Math.max(1, Math.round(((i + 1) / hgt) * (wid / 2)));
      p.hline(cx - half, top + i, half * 2, "#2a5e3c");
      p.px(cx - half, top + i, "#1c4229");
      if (i % 4 === 2) p.hline(cx + half - 3, top + i, 2, "#3f7a4e");
    }
  }
  const balls: [number, number, string][] = [
    [-3, -62, "#c03a3a"], [4, -52, "#e8c050"], [-7, -46, "#7ac0ff"], [7, -36, "#c03a3a"], [-12, -26, "#e8c050"], [2, -28, "#c03a3a"], [12, -20, "#7ac0ff"], [-4, -18, "#e8c050"],
  ];
  for (const [dx, dy, c] of balls) p.rect(cx + dx, base + dy, 2, 2, c);
  // 선물 (트리 아래, 가운데 것은 화분 앞)
  for (const [gx, gw, gh, gc, rc] of [
    [cx - 19, 11, 9, "#4a6a9c", "#e8c050"],
    [cx + 8, 9, 6, "#5e8c6a", "#c03a3a"],
    [cx - 5, 9, 5, "#c03a3a", "#fff4dc"],
  ] as const) {
    p.rect(gx, base - gh, gw, gh, gc);
    p.vline(gx + Math.floor(gw / 2), base - gh, gh, rc);
    p.hline(gx, base - gh + 2, gw, rc);
  }
}
const TREE_LIGHTS: [number, number][] = [
  [1, -66], [-4, -56], [6, -57], [-8, -48], [2, -44], [9, -46], [-13, -34], [-2, -36], [13, -31], [-7, -24], [5, -25], [16, -21], [-15, -16], [0, -16], [10, -14],
];
/** 트리 전구와 별 (빛 덮은 뒤에) */
export function treeLightsHD(p: Px, tMs: number, bloom = 0) {
  const { cx, base } = TREE;
  const step = Math.floor(tMs / 500);
  const halos: [HTMLCanvasElement, number, number][] = [];
  TREE_LIGHTS.forEach(([dx, dy], i) => {
    if ((i + step) % 3 === 0) return;
    const c = BULBS[(i + step) % BULBS.length];
    p.rect(cx + dx, base + dy, 2, 2, c);
    if (bloom) halos.push([halo(hexRgb(c), 4, 0.26 * bloom), cx + dx + 1, base + dy + 1]);
  });
  const sy = base - 78;
  const lit = Math.floor(tMs / 400) % 2 === 0;
  const bright = lit ? "#fff2a0" : "#e8c050";
  p.poly([[cx, sy - 2], [cx + 4, sy + 4], [cx - 4, sy + 4]], bright);
  p.poly([[cx - 4, sy + 1], [cx + 4, sy + 1], [cx, sy + 6]], bright);
  if (bloom) halos.push([halo([255, 226, 130], 10, (lit ? 0.34 : 0.22) * bloom), cx, sy + 2]);
  addHalos(p, halos);
}

/** 러그 위 고양이 (산타 모자 선택) */
export function catHD(p: Px, xmas: boolean) {
  const x = A(PROPS.cat.x) + 10;
  const y = A(PROPS.cat.y) + 8;
  p.ellipse(x + 2, y + 1, 11, 5, K.outline);
  p.ellipse(x + 2, y, 10, 4, "#e8a25a");
  for (let k = x - 2; k < x + 10; k += 4) p.vline(k, y - 2, 4, "#c47f3e");
  p.ellipse(x - 8, y - 3, 5, 4, K.outline);
  p.ellipse(x - 8, y - 3, 4, 3, "#e8a25a");
  p.px(x - 11, y - 7, K.outline);
  p.px(x - 6, y - 7, K.outline);
  p.hline(x - 10, y - 3, 2, K.outline);
  p.hline(x - 7, y - 3, 2, K.outline);
  p.rect(x + 9, y + 1, 5, 2, "#c47f3e");
  if (xmas) {
    p.poly([[x - 13, y - 6], [x - 4, y - 6], [x - 6, y - 14]], "#c03a3a");
    p.hline(x - 13, y - 6, 10, "#f4ecdc");
    p.ellipse(x - 6, y - 14, 1, 1, "#f4ecdc");
  }
}

/** 후원함 (입구 오른쪽) */
export function donationBoxHD(p: Px) {
  const x = A(PROPS.donate.x);
  const y = A(PROPS.donate.y);
  p.ellipse(x + 11, y + 22, 11, 2, "rgba(30,15,8,0.25)");
  p.rect(x + 2, y + 12, 3, 10, K.woodD);
  p.rect(x + 17, y + 12, 3, 10, K.woodD);
  p.rect(x, y, 22, 13, K.woodD);
  p.rect(x + 1, y + 1, 20, 11, K.woodL);
  p.hline(x + 1, y + 1, 20, K.woodH);
  p.rect(x + 6, y + 3, 10, 2, K.woodD); // 넣는 구멍
  p.rect(x + 6, y + 6, 10, 6, "#f6ecd6");
  // 작은 하트
  p.px(x + 8, y + 7, "#c9504a");
  p.px(x + 9, y + 7, "#c9504a");
  p.px(x + 12, y + 7, "#c9504a");
  p.px(x + 13, y + 7, "#c9504a");
  p.hline(x + 8, y + 8, 6, "#c9504a");
  p.hline(x + 9, y + 9, 4, "#c9504a");
  p.hline(x + 10, y + 10, 2, "#c9504a");
}

// ── 밤 조명 지도 ─────────────────────────────────────

export interface LightMaps {
  dark: HTMLCanvasElement; // 곱하기 (흰색 = 그대로)
  glow: HTMLCanvasElement; // 더하기
}

export const AMBIENT: Record<TimeOfDay, string> = {
  night: "#a29ccc",
  sunset: "#d8c2c8",
  dawn: "#d2cade",
  day: "#fbf6ee",
};

/** 램프 위치 (HD) */
export const LAMPS = TABLES.map((t) => ({ x: A(t.x + t.w / 2), y: A(t.y + 5) }));

const mapCache = new Map<string, LightMaps>();
/** 창으로 들어와 바닥에 떨어지는 빛줄기 (입체감 1단계). 시간대마다 색·기울기가 다르고, 흐리거나 비 오면 약하다 */
const BEAM: Record<TimeOfDay, { c: [number, number, number]; a: number; shift: number }> = {
  night: { c: [130, 160, 255], a: 0.075, shift: -14 }, // 푸른 달빛
  dawn: { c: [255, 196, 170], a: 0.08, shift: 34 },
  day: { c: [255, 244, 214], a: 0.085, shift: 18 },
  sunset: { c: [255, 158, 96], a: 0.09, shift: -36 },
};

function windowBeam(ctx: CanvasRenderingContext2D, tod: TimeOfDay, strength: number) {
  const b = BEAM[tod];
  const top = WIN.y + WIN.h - 3; // 창턱
  const bottom = 262; // 바닥 앞쪽
  // 가장자리를 부드럽게: 조금씩 넓어지는 사다리꼴을 여러 겹 (픽셀 그림에 맞게 계단처럼)
  for (let k = 0; k < 4; k++) {
    const g = ctx.createLinearGradient(0, top, 0, bottom);
    const a = b.a * strength * (1 - k * 0.18);
    g.addColorStop(0, `rgba(${b.c.join(",")},${a})`);
    g.addColorStop(0.55, `rgba(${b.c.join(",")},${a * 0.55})`);
    g.addColorStop(1, `rgba(${b.c.join(",")},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(WIN.x + 10 - k * 3, top);
    ctx.lineTo(WIN.x + WIN.w - 10 + k * 3, top);
    ctx.lineTo(WIN.x + WIN.w + 30 + b.shift + k * 7, bottom);
    ctx.lineTo(WIN.x - 30 + b.shift - k * 7, bottom);
    ctx.closePath();
    ctx.fill();
  }
}

/** beam: 창 빛줄기 세기 (맑음·눈 1, 흐림 0.6, 비 0.4) */
export function lightMaps(tod: TimeOfDay, xmas: boolean, mask: HTMLCanvasElement, beam = 1): LightMaps {
  const key = `${tod}:${xmas}:${beam}`;
  const hit = mapCache.get(key);
  if (hit) return hit;
  const night = tod === "night";
  const dimness = night ? 1 : tod === "day" ? 0.15 : 0.55;

  // 곱하기 지도: 바탕은 시간대 어둠, 램프 둘레는 밝게(계단), 창유리는 그대로
  const dark = canvas(ART_W, ART_H);
  const dp = new Px(dark.getContext("2d")!);
  dp.rect(0, 0, ART_W, ART_H, AMBIENT[tod]);
  const lift = (cx: number, cy: number, rx: number, ry: number) => {
    for (let k = 1; k <= 4; k++) {
      const f = 1 - k / 5;
      dp.ctx.globalAlpha = 0.28 * dimness;
      dp.ellipse(cx, cy, Math.round(rx * f + 6), Math.round(ry * f + 4), "#ffffff");
    }
    dp.ctx.globalAlpha = 1;
  };
  for (const l of LAMPS) lift(l.x, l.y - 4, 95, 62);
  if (xmas) lift(TREE.cx, TREE.base - 36, 40, 44);
  // 라운지: 벽난로가 가장 밝고, 스탠드·펜던트
  lift(LOUNGE_LIGHTS.fire.x, LOUNGE_LIGHTS.fire.y + 10, 150, 90);
  lift(LOUNGE_LIGHTS.lamp.x, LOUNGE_LIGHTS.lamp.y + 30, 80, 56);
  for (const l of LOUNGE_LIGHTS.pendants) lift(l.x, l.y + 40, 50, 40);
  dp.ctx.globalCompositeOperation = "destination-out";
  dp.ctx.drawImage(mask, WIN.x, WIN.y);
  dp.ctx.globalCompositeOperation = "destination-over";
  dp.rect(0, 0, ART_W, ART_H, "#ffffff");
  dp.ctx.globalCompositeOperation = "source-over";

  // 더하기 지도: 따뜻한 램프 빛, 창빛
  const glow = canvas(ART_W, ART_H);
  const gp = new Px(glow.getContext("2d")!);
  for (const l of LAMPS) gp.light(l.x, l.y - 4, 84, [255, 190, 110], 0.24 * (night ? 1 : 0.5), 0.7);
  windowBeam(gp.ctx, tod, beam);
  if (night) gp.light(WIN.x + WIN.w / 2, 128, 64, [120, 150, 255], 0.1, 0.55);
  else gp.light(WIN.x + WIN.w / 2, 128, 70, tod === "day" ? [255, 248, 220] : [255, 170, 110], 0.12, 0.55);
  if (xmas) gp.light(TREE.cx, TREE.base - 36, 40, [255, 170, 110], 0.14);
  gp.light(LOUNGE_LIGHTS.fire.x, LOUNGE_LIGHTS.fire.y + 6, 110, [255, 140, 60], 0.28 * (night ? 1 : 0.45), 0.6);
  gp.light(LOUNGE_LIGHTS.lamp.x, LOUNGE_LIGHTS.lamp.y + 24, 64, [255, 200, 130], 0.2 * (night ? 1 : 0.4), 0.8);
  for (const l of LOUNGE_LIGHTS.pendants) gp.light(l.x, l.y + 30, 40, [255, 210, 150], 0.18 * (night ? 1 : 0.4), 0.8);

  // 빛 번짐 (움직이지 않는 불빛): 스탠드 갓 아래, 라운지 스탠드·펜던트, 촛불, 벽난로 불꽃
  const bl = BLOOM[tod];
  const warm: [number, number, number] = [255, 232, 170];
  for (const l of LAMPS) gp.light(l.x, l.y - 14, 17, warm, 0.3 * bl, 0.42);
  gp.light(LOUNGE_LIGHTS.lamp.x, LOUNGE_LIGHTS.lamp.y + 9, 13, warm, 0.3 * bl, 0.5);
  for (const l of LOUNGE_LIGHTS.pendants) gp.light(l.x, l.y, 9, warm, 0.3 * bl, 0.6);
  for (const x of [FIRE.x - 1, FIRE.x + FIRE.w]) gp.light(x, 25, 5, [255, 214, 130], 0.34 * bl);
  gp.light(FIRE.x + FIRE.w / 2, 90, FIRE.w / 2 - 4, [255, 170, 80], 0.2 * bl, 0.45);

  const maps = { dark, glow };
  mapCache.set(key, maps);
  return maps;
}
