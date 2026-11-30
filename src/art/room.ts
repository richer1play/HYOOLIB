// 제1열람실. 320x192 픽셀 한 화면.
// 위쪽 72px 은 벽(서가·창문), 아래는 나무 바닥.

import { Painter, seeded, sprite, bake } from "./pixel";
import { drawGarland } from "./xmas";
import { C, BOOK_COLORS } from "./palette";

export { ROOM_W, ROOM_H, FLOOR_Y, TABLES, SEATS, PROPS, type Seat } from "../shared/layout";
import { ROOM_W, ROOM_H, FLOOR_Y, PROPS } from "../shared/layout";

// ── 벽 ──────────────────────────────────────────────

function wall(p: Painter) {
  p.rect(0, 0, ROOM_W, FLOOR_Y, C.wall);
  // 벽지 점무늬
  for (let y = 10; y < 56; y += 6) {
    for (let x = (y / 6) % 2 === 0 ? 2 : 5; x < ROOM_W; x += 6) p.px(x, y, C.wallShade);
  }
  // 천장 들보
  p.rect(0, 0, ROOM_W, 5, C.beam);
  p.hline(0, 5, ROOM_W, C.beamLight);
  // 징두리 판벽
  p.rect(0, 56, ROOM_W, 16, C.woodLight);
  p.hline(0, 56, ROOM_W, C.woodHighlight);
  p.hline(0, 57, ROOM_W, C.woodMid);
  for (let x = 10; x < ROOM_W; x += 20) {
    p.box(x, 60, 14, 9, C.woodMid);
  }
  p.rect(0, 70, ROOM_W, 2, C.beam);
}

// ── 서가 ────────────────────────────────────────────

function bookshelf(p: Painter, x: number, y: number, w: number, h: number, seed: number) {
  const rnd = seeded(seed);
  // 몸체
  p.rect(x, y, w, h, C.woodDark);
  p.rect(x + 3, y + 5, w - 6, h - 7, C.shelfBack);
  // 위 장식
  p.rect(x - 1, y, w + 2, 4, C.woodMid);
  p.hline(x - 1, y, w + 2, C.woodHighlight);
  p.hline(x - 1, y + 4, w + 2, C.woodDark);
  // 기둥
  p.rect(x, y + 4, 3, h - 4, C.wood);
  p.rect(x + w - 3, y + 4, 3, h - 4, C.wood);
  p.vline(x, y + 4, h - 4, C.woodMid);
  const mid = x + Math.floor(w / 2) - 1;
  p.rect(mid, y + 4, 2, h - 4, C.wood);

  const rowH = 19;
  let plants = 0;
  for (let ry = y + 5; ry + rowH <= y + h; ry += rowH) {
    // 선반
    p.rect(x + 3, ry + rowH - 2, w - 6, 2, C.woodMid);
    p.hline(x + 3, ry + rowH - 2, w - 6, C.woodHighlight);
    // 책 채우기 (칸 두 개)
    for (const [bx0, bx1] of [
      [x + 3, mid],
      [mid + 2, x + w - 3],
    ]) {
      let bx = bx0 + 1;
      while (bx < bx1 - 1) {
        const r = rnd();
        if (r < 0.06) {
          bx += 3; // 빈 틈
          continue;
        }
        if (r < 0.085 && plants < 2 && bx + 6 < bx1) {
          // 작은 화분 (서가 하나에 2개까지)
          plants++;
          p.rect(bx + 1, ry + rowH - 6, 4, 4, C.pot);
          p.hline(bx + 1, ry + rowH - 6, 4, C.potDark);
          p.rect(bx, ry + rowH - 10, 6, 4, C.plant);
          p.px(bx + 2, ry + rowH - 11, C.plant);
          p.px(bx + 1, ry + rowH - 9, C.plantDark);
          p.px(bx + 4, ry + rowH - 8, C.plantDark);
          bx += 7;
          continue;
        }
        const bw = 2 + Math.floor(rnd() * 3);
        const bh = 11 + Math.floor(rnd() * 6);
        if (bx + bw > bx1 - 1) break;
        const color = BOOK_COLORS[Math.floor(rnd() * BOOK_COLORS.length)];
        const top = ry + rowH - 2 - bh;
        p.rect(bx, top, bw, bh, color);
        p.vline(bx + bw - 1, top, bh, "rgba(0,0,0,0.25)");
        if (bh > 10 && rnd() < 0.5) p.hline(bx, top + 2, bw - 1, "rgba(255,255,255,0.35)");
        bx += bw;
      }
    }
  }
}

// ── 창문 ────────────────────────────────────────────

/** 창문 위치·크기 (하늘 캔버스와 같은 크기) */
export const WINDOW = { x: 134, y: 10, w: 52, h: 46 };

function archTest(x: number, y: number, w: number, h: number) {
  const r = Math.floor(w / 2);
  const cx = x + r;
  return (px: number, py: number, inset: number) => {
    if (py < y + r) {
      const dx = px - cx + 0.5;
      const dy = py - (y + r) + 0.5;
      return dx * dx + dy * dy <= (r - inset) * (r - inset);
    }
    return px >= x + inset && px < x + w - inset && py < y + h - inset;
  };
}

/** 창유리 모양 (하늘을 이 모양으로 잘라 붙임) */
export function windowMask(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = WINDOW.w;
  c.height = WINDOW.h;
  const p = new Painter(c.getContext("2d")!);
  const inside = archTest(0, 0, WINDOW.w, WINDOW.h);
  for (let y = 0; y < WINDOW.h; y++) for (let x = 0; x < WINDOW.w; x++) if (inside(x, y, 3)) p.px(x, y, "#000");
  return c;
}

/** 창틀·창살·창턱 소품만 (하늘 없이) — 하늘 위에 덮어 그린다 */
export function windowOverlay(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = ROOM_W;
  c.height = ROOM_H;
  windowArch(new Painter(c.getContext("2d")!), WINDOW.x, WINDOW.y, WINDOW.w, WINDOW.h, false);
  return c;
}

function windowArch(p: Painter, x: number, y: number, w: number, h: number, withSky = true) {
  const r = Math.floor(w / 2);
  const cx = x + r;
  const inArch = archTest(x, y, w, h);
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) {
      if (!inArch(px, py, 0)) continue;
      if (!inArch(px, py, 3)) {
        p.px(px, py, inArch(px, py, 1) ? C.wood : C.woodDark);
        continue;
      }
      if (!withSky) continue;
      // 밤하늘 그라데이션 (4단계)
      const t = (py - y) / h;
      const sky = ["#1a2342", "#212d52", "#2a3863", "#344576"][Math.min(3, Math.floor(t * 4))];
      p.px(px, py, sky);
    }
  }
  // 별 (하늘 없이 그릴 때는 건너뜀)
  const rnd = seeded(7);
  for (let i = 0; withSky && i < 14; i++) {
    const sx = x + 4 + Math.floor(rnd() * (w - 8));
    const sy = y + 4 + Math.floor(rnd() * (h - 12));
    if (inArch(sx, sy, 4)) p.px(sx, sy, rnd() < 0.3 ? C.white : C.star);
  }
  // 초승달
  if (withSky) {
    p.disc(cx + 9, y + 15, 5, C.moon);
    p.disc(cx + 11, y + 13, 4, "#212d52");
  }
  // 창살
  p.rect(cx - 1, y + 3, 2, h - 6, C.wood);
  p.rect(x + 3, y + r + 6, w - 6, 2, C.wood);
  // 창턱 + 화분
  p.rect(x - 3, y + h - 1, w + 6, 4, C.woodLight);
  p.hline(x - 3, y + h - 1, w + 6, C.woodHighlight);
  p.hline(x - 3, y + h + 3, w + 6, C.woodDark);
  p.rect(x + 6, y + h - 6, 6, 5, C.pot);
  p.hline(x + 6, y + h - 6, 6, C.potDark);
  p.rect(x + 4, y + h - 11, 10, 5, C.plant);
  p.rect(x + 6, y + h - 13, 6, 2, C.plant);
  p.px(x + 6, y + h - 9, C.plantDark);
  p.px(x + 10, y + h - 10, C.plantDark);
  p.px(x + 12, y + h - 8, C.plantDark);
  // 촛불
  p.rect(x + w - 12, y + h - 6, 3, 5, C.page);
  p.px(x + w - 11, y + h - 7, "#f0a040");
  p.px(x + w - 11, y + h - 8, "#ffd070");
}

function curtain(p: Painter, x: number, y: number, h: number, flip: boolean) {
  for (let i = 0; i < 7; i++) {
    const col = i % 3 === 2 ? C.curtainShade : C.curtain;
    // 아래로 갈수록 바깥으로 묶인 커튼
    const len = h - (flip ? i : 6 - i) * 2;
    p.vline(flip ? x + 6 - i : x + i, y, len, col);
  }
  p.rect(x - 1, y + h - 18, 9, 2, C.brass);
}

// ── 바닥 ────────────────────────────────────────────

function floor(p: Painter) {
  const plankH = 6;
  for (let y = FLOOR_Y, row = 0; y < ROOM_H; y += plankH, row++) {
    p.rect(0, y, ROOM_W, plankH, row % 2 ? C.floorA : C.floorB);
    p.hline(0, y, ROOM_W, C.floorLine);
    p.hline(0, y + 1, ROOM_W, C.floorLight);
    const offset = (row * 23) % 40;
    for (let x = offset; x < ROOM_W; x += 40) p.vline(x, y, plankH, C.floorLine);
  }
  // 벽 밑 그림자
  p.rect(0, FLOOR_Y, ROOM_W, 2, "rgba(40,20,10,0.25)");
}

function rug(p: Painter, x: number, y: number, w: number, h: number) {
  p.rect(x + 1, y, w - 2, h, C.rugBorder);
  p.rect(x, y + 1, w, h - 2, C.rugBorder);
  p.rect(x + 2, y + 2, w - 4, h - 4, C.rug);
  p.box(x + 4, y + 4, w - 8, h - 8, C.rugPattern);
  for (let dx = 12; dx < w - 10; dx += 12) {
    const cx = x + dx;
    const cy = y + Math.floor(h / 2);
    p.px(cx, cy - 2, C.rugPattern);
    p.hline(cx - 1, cy - 1, 3, C.rugPattern);
    p.hline(cx - 2, cy, 5, C.rugPattern);
    p.hline(cx - 1, cy + 1, 3, C.rugPattern);
    p.px(cx, cy + 2, C.rugPattern);
  }
  // 술 장식
  for (let dx = 2; dx < w - 1; dx += 3) {
    p.px(x + dx, y - 1, C.rugPattern);
    p.px(x + dx, y + h, C.rugPattern);
  }
}

// ── 가구 ────────────────────────────────────────────

export function tableTop(p: Painter, t: { x: number; y: number; w: number }) {
  const { x, y, w } = t;
  // 바닥 그림자
  p.rect(x + 2, y + 20, w - 4, 3, "rgba(40,20,10,0.18)");
  // 다리
  p.rect(x + 3, y + 12, 3, 9, C.woodDark);
  p.rect(x + w - 6, y + 12, 3, 9, C.woodDark);
  // 상판
  p.rect(x, y, w, 9, C.woodLight);
  p.hline(x, y, w, C.woodHighlight);
  p.hline(x + 1, y + 1, w - 2, C.woodHighlight);
  for (let gx = x + 9; gx < x + w - 4; gx += 17) p.hline(gx, y + 4, 6, C.woodMid);
  // 앞면
  p.rect(x, y + 9, w, 4, C.wood);
  p.hline(x, y + 12, w, C.woodDark);
}

/** 초록 갓 스탠드 (빛은 lampGlow 로 따로) */
export function bankerLamp(p: Painter, cx: number, baseY: number) {
  p.rect(cx - 4, baseY - 2, 9, 2, C.brassDark);
  p.rect(cx - 3, baseY - 3, 7, 1, C.brass);
  p.vline(cx, baseY - 9, 6, C.brass);
  p.rect(cx - 6, baseY - 13, 13, 4, C.lampShade);
  p.hline(cx - 5, baseY - 14, 11, C.lampShade);
  p.hline(cx - 5, baseY - 13, 11, C.lampShadeLight);
  p.hline(cx - 6, baseY - 10, 13, "#fff0b8");
}

export function lampGlow(p: Painter, cx: number, cy: number) {
  // 계단형 빛 번짐 3겹
  p.disc(cx, cy, 34, C.glow);
  p.disc(cx, cy, 22, C.glow);
  p.disc(cx, cy, 12, C.glow);
}

const CHAIR_BACK = sprite("chair-back", [
  ".oooooooooo.",
  "oWWWWWWWWWWo",
  "oWwwwwwwwwWo",
  "oWWWWWWWWWWo",
  "oWo......oWo",
  "oWo......oWo",
  "oWo......oWo",
  "oWo......oWo",
]);

const CHAIR_FRONT = sprite("chair-front", [
  ".oooooooooo.",
  "oWWWWWWWWWWo",
  "oWwwwwwwwwWo",
  "oWWWWWWWWWWo",
  "oWo......oWo",
  "oRRRRRRRRRRo",
  "oRrrrrrrrrRo",
  "oooooooooooo",
  ".o........o.",
  ".o........o.",
]);

const CHAIR_PAL = {
  o: C.woodDark,
  W: C.wood,
  w: C.woodMid,
  R: C.cushion,
  r: "#c96a5e",
};

let chairBackC: HTMLCanvasElement | undefined;
let chairFrontC: HTMLCanvasElement | undefined;
export const chairBack = () => (chairBackC ??= bake(CHAIR_BACK, CHAIR_PAL));
export const chairFront = () => (chairFrontC ??= bake(CHAIR_FRONT, CHAIR_PAL));

// 손으로 찍은 "신간" (7x7 두 글자, 사이 2칸)
const SHIN = ["..o...o", "..o...o", ".o.o..o", "o...o.o", "......o", ".o.....", ".ooooo."];
const GAN = ["oooo.o.", "...o.o.", "..o..oo", ".o...o.", ".....o.", ".o.....", ".ooooo."];
const SINGAN = sprite("singan", SHIN.map((r, i) => r + ".." + GAN[i]));
let singanC: HTMLCanvasElement | undefined;
export const singan = () => (singanC ??= bake(SINGAN, { o: "#7a3b30" }));

// 이달의 신간 진열대 (표지를 앞으로 세워 둔 2단 진열대)
const NEW_COVERS = ["#e7a6a6", "#4a6a9c", "#d9a94a", "#5e8c6a", "#8a5a8c"];

export function newReleaseStand(p: Painter, x: number, y: number) {
  const w = 52;
  // 다리 + 그림자
  p.rect(x + 2, y + 40, w - 4, 3, "rgba(40,20,10,0.2)");
  p.rect(x + 3, y + 30, 3, 11, C.woodDark);
  p.rect(x + w - 6, y + 30, 3, 11, C.woodDark);
  // 간판
  p.rect(x + 8, y - 12, w - 16, 10, C.woodDark);
  p.rect(x + 9, y - 11, w - 18, 8, "#f6ecd6");
  p.blit(singan(), x + 18, y - 11);
  p.vline(x + 12, y - 2, 3, C.woodDark);
  p.vline(x + w - 13, y - 2, 3, C.woodDark);
  // 두 단
  for (let tier = 0; tier < 2; tier++) {
    const ty = y + tier * 15;
    p.rect(x, ty + 12, w, 3, C.woodMid);
    p.hline(x, ty + 12, w, C.woodHighlight);
    for (let i = 0; i < 4; i++) {
      const bx = x + 3 + i * 12;
      const col = NEW_COVERS[(i + tier * 2) % NEW_COVERS.length];
      p.rect(bx, ty, 10, 12, C.outline);
      p.rect(bx + 1, ty + 1, 8, 11, col);
      p.hline(bx + 2, ty + 3, 6, "rgba(255,255,255,0.7)");
      p.hline(bx + 2, ty + 5, 4, "rgba(255,255,255,0.5)");
      p.rect(bx + 3, ty + 7, 4, 3, "rgba(0,0,0,0.18)");
    }
  }
}

// 음악 코너: 낮은 장 + 턴테이블
export function musicCorner(p: Painter, x: number, y: number) {
  const w = 44;
  p.rect(x + 1, y + 26, w - 2, 3, "rgba(40,20,10,0.2)");
  p.rect(x, y + 8, w, 19, C.wood);
  p.hline(x, y + 8, w, C.woodHighlight);
  p.rect(x + 3, y + 12, 18, 12, C.woodDark);
  p.rect(x + 23, y + 12, 18, 12, C.woodDark);
  // LP 꽂힌 칸
  ["#d9a94a", "#4a6a9c", "#b4544a", "#e6dcc8", "#5e8c6a"].forEach((col, i) =>
    p.rect(x + 4 + i * 3, y + 13, 2, 11, col),
  );
  p.px(x + 31, y + 18, C.brass);
  p.px(x + 33, y + 18, C.brass);
  // 턴테이블
  p.rect(x + 6, y, 26, 8, "#5a4a52");
  p.hline(x + 6, y, 26, "#7a6a72");
  p.rect(x + 9, y + 1, 14, 6, C.vinyl);
  p.hline(x + 10, y + 3, 12, "#3a3238");
  p.rect(x + 14, y + 3, 4, 2, C.vinylLabel);
  p.vline(x + 27, y + 1, 4, "#c0c0c8");
  p.hline(x + 21, y + 4, 6, "#c0c0c8");
  // 음표
  p.vline(x + 40, y - 9, 6, C.outline);
  p.rect(x + 38, y - 4, 3, 2, C.outline);
  p.hline(x + 40, y - 9, 3, C.outline);
}

export function tallPlant(p: Painter, x: number, y: number) {
  p.rect(x + 2, y + 18, 10, 9, C.pot);
  p.hline(x + 1, y + 18, 12, C.potDark);
  p.rect(x + 3, y + 26, 8, 1, C.potDark);
  const leaves: [number, number, number, number][] = [
    [5, 0, 4, 6], [1, 4, 5, 5], [8, 3, 5, 5], [0, 10, 6, 4], [8, 9, 6, 5], [4, 7, 6, 6], [3, 13, 8, 5],
  ];
  leaves.forEach(([lx, ly, lw, lh], i) => {
    p.rect(x + lx, y + ly, lw, lh, i % 2 ? C.plantDark : C.plant);
  });
  p.px(x + 6, y + 2, "#7fbe8a");
  p.px(x + 2, y + 6, "#7fbe8a");
}

// 러그 위에서 자는 도서관 고양이
const CAT = sprite("cat", [
  "..o.o.........",
  ".oxoxo........",
  ".oxxxxooooo...",
  "ozxxzxxxxxxoo.",
  "oxxxxxxxxXxxxo",
  "oxwwxxxxXxxXxo",
  ".oXXXXXXXXXXo.",
  "..oooooooooo..",
]);
let catC: HTMLCanvasElement | undefined;
export const cat = () =>
  (catC ??= bake(CAT, { o: C.outline, x: "#e8a25a", X: "#c47f3e", z: C.outline, w: "#fff4dc" }));

let hyuC: HTMLCanvasElement | undefined;
/** "휴" 글자 (명패용, HD 에서도 씀) */
export const hyuGlyph = (color = C.beam) => (hyuC ??= bake(HYU, { o: color }));

// 손으로 찍은 "휴" 글자 (9x8)
const HYU = sprite("hyu", [
  "....o....",
  ".ooooooo.",
  "...ooo...",
  "..o...o..",
  "...ooo...",
  "ooooooooo",
  "..o...o..",
  "..o...o..",
]);

// ── 방 전체 (캐릭터·책상 위 소품 제외) ────────────────

/** 움직이지 않고 늘 캐릭터 뒤에 깔리는 배경: 벽, 서가, 창문, 바닥, 러그, 매트 */
export function drawBackground(p: Painter, opts: { xmas?: boolean } = {}) {
  wall(p);
  bookshelf(p, 6, 8, 116, 64, 11);
  bookshelf(p, 198, 8, 116, 64, 23);
  curtain(p, 126, 8, 54, false);
  curtain(p, 187, 8, 54, true);
  windowArch(p, WINDOW.x, WINDOW.y, WINDOW.w, WINDOW.h);
  if (opts.xmas) drawGarland(p, ROOM_W);
  // "휴" 명패
  p.rect(153, 60, 14, 10, C.brassDark);
  p.rect(154, 61, 12, 8, C.brass);
  p.blit(bake(HYU, { o: C.beam }), 156, 61);
  floor(p);
  rug(p, 96, 140, 128, 34);
  // 입구 매트
  p.rect(140, 184, 40, 8, C.cushion);
  p.box(141, 185, 38, 7, "#c96a5e");
}

/** 시안 보드용: 배경 + 소품 (캐릭터와 깊이 정렬 없이) */
export function drawRoomBack(p: Painter) {
  drawBackground(p);
  newReleaseStand(p, PROPS.stand.x, PROPS.stand.y);
  musicCorner(p, PROPS.music.x, PROPS.music.y);
  tallPlant(p, PROPS.plantR.x, PROPS.plantR.y);
  tallPlant(p, PROPS.plantL.x, PROPS.plantL.y);
}
