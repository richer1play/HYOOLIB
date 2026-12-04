// 화면 위아래에 남는 자리(세로로 긴 휴대폰)를 채우는 "방이 이어지는" 그림.
// 위: 열람실은 2층 회랑(난간·위층 서가·둥근 창·천장 펜던트), 라운지는 높은 벽지·나무 천장·천창.
// 아래: 바닥이 이어지다가 앞쪽 가구(낮은 서가·화분)의 그림자.
// 걷는 곳·좌석·서버 좌표(320x192)는 그대로다. 보기만 하는 그림 (눌렀을 때는 예전 검은 띠와 같이 가까운 바닥으로 걸어감).
// 시간대마다 한 번만 만들고(방과 같은 시간대 어둠), 바깥 끝은 계단처럼 화면 바탕색으로 사라진다.

import { Px, rng, canvas, ART_W, READ_ART_W } from "./px";
import { K, bookshelfHD, AMBIENT } from "./room";
import { LOUNGE_LIGHTS } from "./lounge";
import { LOUNGE_X, WALL_X, WALL_W } from "../../shared/layout";
import type { TimeOfDay } from "../sky";

/** 위·아래 그림 높이 (HD px). 이보다 더 남는 자리는 화면 바탕색 */
export const EXT = 168; // 큰 휴대폰(B 기본, 그림 3배)의 위아래 빈 자리까지
const BG = "#1f1619"; // view.ts 화면 바탕과 같은 색
const OUT = "#2a1a14";
const RW = READ_ART_W;
const LX = Math.round(LOUNGE_X * 1.5);
const PX0 = Math.round(WALL_X * 1.5);
const PX1 = Math.round((WALL_X + WALL_W) * 1.5);

/** 열람실 천장 펜던트 (HD x) */
const PENDANTS = [96, 384];
/** 라운지 천창 */
const SKY: Record<TimeOfDay, [string, string]> = {
  night: ["#1a2342", "#2a3a62"],
  dawn: ["#b8a8c8", "#e0c0c0"],
  day: ["#8ab8dc", "#b4d4ec"],
  sunset: ["#c87a5a", "#e8a870"],
};

export interface Overscan {
  above: HTMLCanvasElement;
  below: HTMLCanvasElement;
  h: number;
}

const cache = new Map<string, Overscan>();

export function overscanHD(tod: TimeOfDay): Overscan {
  const hit = cache.get(tod);
  if (hit) return hit;
  const above = canvas(ART_W, EXT);
  const below = canvas(ART_W, EXT);
  const a = new Px(above.getContext("2d")!);
  const b = new Px(below.getContext("2d")!);
  drawAbove(a, tod);
  drawBelow(b);
  // 방과 같은 시간대 어둠 (곱하기)
  for (const p of [a, b]) p.night(AMBIENT[tod], ART_W, EXT);
  // 위층은 램프에서 멀어 조금 더 어둡게, 아래 앞쪽 가구는 그림자라 더 어둡게 (계단 3단)
  lights(a, tod);
  fadeOut(a, "up");
  fadeOut(b, "down");
  const o = { above, below, h: EXT };
  cache.set(tod, o);
  return o;
}

/** 위쪽 그림: 아래 끝(y = EXT)이 방의 맨 위(방 y 0)에 닿는다 */
function drawAbove(p: Px, tod: TimeOfDay) {
  const Y = (v: number) => EXT + v; // 방 좌표(음수) → 이 그림의 y
  // ── 열람실: 2층 회랑 ──
  // 천장 (나무 격자)
  p.rect(0, 0, RW, Y(-96), K.beam2);
  for (let cy = Y(-100) - 26; cy > -26; cy -= 26)
    for (let x = 4; x < RW; x += 40) {
      p.rect(x + 4, cy + 4, 28, 20, K.wood);
      p.rect(x + 6, cy + 6, 24, 16, K.woodD);
    }
  p.rect(0, Y(-100), RW, 4, K.beam);
  // 위층 벽 + 서가
  p.rect(0, Y(-96), RW, 84, K.wall);
  for (let x = 0; x < RW; x += 10) p.dither(x, Y(-94), 2, 80, K.wall, K.wallShade, 0.5);
  bookshelfHD(p, 9, Y(-90), 174, 64, 41);
  bookshelfHD(p, 297, Y(-90), 174, 64, 47);
  roseWindow(p, 240, Y(-62), 22, tod);
  // 펜던트 줄 (천장에서 난간 위까지)
  for (const x of PENDANTS) {
    p.vline(x, Y(-96), 30, OUT);
    p.rect(x - 9, Y(-66), 19, 5, K.lampG);
    p.hline(x - 6, Y(-67), 13, K.lampG);
    p.hline(x - 8, Y(-64), 17, K.lampGL);
    p.rect(x - 2, Y(-61), 5, 2, "#f6e4b0");
  }
  // 난간 (회랑 마루 끝)
  p.rect(0, Y(-42), RW, 4, K.woodM);
  p.hline(0, Y(-42), RW, K.woodH);
  p.hline(0, Y(-39), RW, K.wood);
  for (let x = 3; x < RW; x += 8) {
    p.rect(x, Y(-38), 3, 24, K.wood);
    p.vline(x, Y(-38), 24, K.woodL);
  }
  for (const x of [0, 117, 237, 357, RW - 6]) {
    p.rect(x, Y(-46), 6, 34, K.woodD);
    p.vline(x + 1, Y(-46), 34, K.wood);
    p.rect(x - 1, Y(-48), 8, 3, K.woodH);
  }
  p.rect(0, Y(-15), RW, 3, K.woodM);
  // 회랑 마루 앞면 (방 맨 위 들보 위)
  p.rect(0, Y(-12), RW, 12, K.wood);
  p.hline(0, Y(-12), RW, K.woodH);
  for (let x = 2; x < RW; x += 10) p.rect(x, Y(-7), 5, 4, K.woodM);
  p.hline(0, Y(-1), RW, K.woodD);

  // ── 칸막이 기둥 ──
  p.rect(PX0, 0, PX1 - PX0, EXT, K.beam2);
  p.vline(PX0, 0, EXT, K.woodD);
  p.vline(PX1 - 1, 0, EXT, K.woodD);
  p.vline(PX0 + 2, 0, EXT, K.woodM);

  // ── 라운지: 높은 벽지 + 나무 천장 + 천창 ──
  const w = ART_W - LX;
  // 천장 판자
  for (let y = 0, row = 0; y < Y(-66); y += 6, row++) {
    p.rect(LX, y, w, 6, row % 2 ? K.woodM : K.wood);
    p.hline(LX, y, w, K.woodD);
  }
  // 천창 (시간대 하늘)
  const sx = LX + Math.round(w / 2) - 60;
  const [s0, s1] = SKY[tod];
  const st = Y(-72) - 52; // 천창 위 끝
  p.rect(sx - 4, st, 128, 52, K.beam);
  p.rect(sx, st + 4, 120, 44, s0);
  p.rect(sx, st + 4, 120, 22, s1);
  for (let x = sx + 30; x < sx + 120; x += 30) p.rect(x - 1, st + 4, 3, 44, K.beam);
  if (tod === "night") for (const [dx, dy] of [[12, 8], [47, 14], [76, 6], [104, 16], [62, 24]]) p.px(sx + dx, st + dy, "#f0e0a0");
  // 큰 들보
  for (let x = LX + 20; x < ART_W; x += 96) p.rect(x, 0, 8, Y(-66), K.beam);
  p.rect(LX, Y(-70), w, 6, K.beam);
  // 몰딩
  p.rect(LX, Y(-64), w, 5, K.woodM);
  p.hline(LX, Y(-64), w, K.woodH);
  p.hline(LX, Y(-60), w, K.woodD);
  // 벽지 (방 벽지와 같은 무늬로 이어짐)
  p.rect(LX, Y(-59), w, 59, "#3e5648");
  for (let x = LX + 4; x < ART_W; x += 12) p.rect(x, Y(-59), 2, 59, "#46604f");
  for (let x = LX + 10; x < ART_W; x += 12) for (let y = Y(-56); y < EXT; y += 12) p.px(x, y, "#5c7862");
  // 액자 둘 (풍경·식물)
  frame(p, LX + 50, Y(-48), 34, 24, ["#e0a870", "#c86a4a", "#5a3a4a"]);
  frame(p, ART_W - 92, Y(-50), 26, 30, ["#d6c19c", "#3f7a4e", "#6aa070"]);
  // 펜던트 줄이 천장까지
  for (const l of LOUNGE_LIGHTS.pendants) {
    p.vline(l.x, Y(-66), 66, OUT);
    p.rect(l.x - 3, Y(-66), 7, 2, K.brassD);
  }
}

/** 둥근 창 (스테인드글라스, 여덟 조각) */
function roseWindow(p: Px, cx: number, cy: number, r: number, tod: TimeOfDay) {
  const glass = tod === "night" ? ["#2a3a62", "#3a2a52", "#2a4a4a", "#4a3a2a"] : ["#5d7ea0", "#9c3c34", "#3f6e52", "#c99a3c"];
  for (let y = -r; y <= r; y++)
    for (let x = -r; x <= r; x++) {
      const d = Math.hypot(x, y);
      if (d > r) continue;
      let c: string;
      if (d > r - 3) c = K.woodM;
      else if (d < 5) c = K.brass;
      else {
        const k = Math.floor(((Math.atan2(y, x) + Math.PI) / (Math.PI * 2)) * 8);
        const edge = Math.abs(Math.sin(Math.atan2(y, x) * 4)) < 0.12;
        c = edge ? K.woodD : glass[k % 4];
      }
      p.px(cx + x, cy + y, c);
    }
}

function frame(p: Px, x: number, y: number, w: number, h: number, c: [string, string, string]) {
  p.rect(x, y, w, h, K.brassD);
  p.rect(x + 2, y + 2, w - 4, h - 4, c[0]);
  p.rect(x + 2, y + Math.round(h * 0.55), w - 4, h - 4 - Math.round(h * 0.55) + 2, c[1]);
  p.rect(x + Math.round(w * 0.6), y + 4, 4, 4, c[2]);
  p.hline(x, y, w, K.brass);
}

/** 아래쪽 그림: 위 끝(y = 0)이 방의 맨 아래(방 y 288)에 닿는다 */
function drawBelow(p: Px) {
  const r = rng(77);
  const top = 288;
  // 바닥이 이어진다 (방과 같은 판 높이 규칙)
  floor(p, 0, RW, top, [K.floor1, K.floor2, K.floor3, K.floorLine], 37, 60, r);
  floor(p, LX, ART_W - LX, top, ["#8e5f3c", "#835735", "#9a6c47", "#61401f"], 23, 40, r);
  // 칸막이 끝면은 방 안에서 끝남: 아래는 바닥만
  p.rect(PX0, 0, PX1 - PX0, EXT, K.floor2);

  // 앞쪽 가구 (보는 사람 쪽에 더 가까워 그늘이 진다): 낮은 서가 + 그 위 책·화분
  const SHADE = "rgba(16,8,6,0.45)";
  const shelf = (x: number, w: number, seed: number) => {
    const s = rng(seed);
    const y = 46;
    let bx = x + 10;
    while (bx < x + w - 24) {
      const t = s();
      if (t < 0.2) {
        p.rect(bx + 1, y - 9, 9, 8, K.pot);
        p.hline(bx + 1, y - 9, 9, K.potD);
        p.ellipse(bx + 5, y - 14, 6, 5, K.leaf);
        p.px(bx + 3, y - 17, K.leafL);
        bx += 18;
      } else if (t < 0.55) {
        const n = 2 + Math.floor(s() * 3);
        for (let k = 0; k < n; k++) {
          const bw = 16 + Math.floor(s() * 6);
          const c = ["#9c3c34", "#3f6e52", "#36557f", "#c99a3c", "#6e4a76"][Math.floor(s() * 5)];
          p.rect(bx + ((k * 3) % 5), y - 6 - k * 4, bw, 4, c);
          p.hline(bx + ((k * 3) % 5), y - 6 - k * 4, bw, "rgba(255,230,160,0.35)");
        }
        bx += 30;
      } else bx += 12 + Math.floor(s() * 16);
    }
    bookshelfHD(p, x, y, w, EXT - y + 20, seed);
    p.rect(x - 2, y - 20, w + 4, EXT - y + 20, SHADE);
  };
  shelf(-6, 180, 5);
  shelf(306, 180, 9);
  // 가운데 입구 쪽은 바닥이 더 이어지다 문턱
  p.rect(190, 66, 100, 4, K.woodM);
  p.hline(190, 66, 100, K.woodH);
  p.rect(190, 70, 100, 3, "rgba(20,10,5,0.25)");

  // 라운지 앞쪽: 낮은 화분 상자 둘
  const box = (x: number, w: number) => {
    for (let k = x + 6; k < x + w - 8; k += 14) {
      p.ellipse(k + 5, 36, 8, 9, K.leafD);
      p.ellipse(k + 4, 33, 6, 6, K.leaf);
      p.px(k + 2, 29, K.leafL);
    }
    p.rect(x, 44, w, 6, K.woodM);
    p.hline(x, 44, w, K.woodH);
    p.rect(x, 50, w, EXT - 50, K.wood);
    for (let k = x + 10; k < x + w - 10; k += 30) p.rect(k, 54, 22, 14, K.woodM);
    p.rect(x - 2, 20, w + 4, EXT - 20, SHADE);
  };
  box(LX + 6, 120);
  box(ART_W - 140, 140);
}

function floor(p: Px, x: number, w: number, top: number, c: [string, string, string, string], step: number, gap: number, r: () => number) {
  let y = 108;
  for (let row = 0; y < top + EXT; row++) {
    const hgt = 7 + Math.floor(row * 0.5);
    if (y + hgt > top) {
      const ly = y - top;
      p.rect(x, ly, w, hgt, row % 2 ? c[0] : c[1]);
      p.hline(x, ly, w, c[3]);
      p.hline(x, ly + 1, w, c[2]);
      const off = (row * step) % gap;
      for (let xx = x + off; xx < x + w; xx += gap) p.vline(xx, ly, hgt, c[3]);
      for (let k = 0; k < 6; k++) p.hline(x + Math.floor(r() * w), ly + 2 + Math.floor(r() * Math.max(1, hgt - 3)), 3 + Math.floor(r() * 5), "rgba(90,55,30,0.3)");
    }
    y += hgt;
  }
}

/** 위층 펜던트 불빛 (더하기) + 전구 */
function lights(p: Px, tod: TimeOfDay) {
  const night = tod === "night";
  const Y = (v: number) => EXT + v;
  for (const x of PENDANTS) {
    p.light(x, Y(-56), 40, [255, 190, 110], 0.22 * (night ? 1 : 0.45), 0.8);
    p.hline(x - 2, Y(-61), 5, "#fff4c8");
  }
}

/** 바깥 끝을 화면 바탕색으로 (계단 4단) */
function fadeOut(p: Px, dir: "up" | "down") {
  const steps = [0.85, 0.62, 0.4, 0.2];
  const band = 7;
  steps.forEach((a, i) => {
    const y = dir === "up" ? i * band : EXT - (i + 1) * band;
    p.rect(0, y, ART_W, band, hexA(BG, a));
  });
}

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}
