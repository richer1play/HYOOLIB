// 시안 A: HD 픽셀 + 빛. 640x360, 캐릭터 약 32px, 밤 조명(어둡게 덮고 빛을 더함).

import { Px, rng, canvas } from "./common";

const W = 640;
const H = 360;

const K = {
  outline: "#4a2e2e",
  skin: "#f6d2b8",
  skinShade: "#e4ae94",
  blush: "#f08f8a",
  wall: "#d6c19c",
  wallShade: "#c6ae86",
  wallLight: "#e3d1ae",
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
  page: "#fbf3e2",
  pageS: "#e4d6bc",
  brass: "#d4a84c",
  brassD: "#9a7430",
  lampG: "#2e6a46",
  lampGL: "#4e8e62",
};

const BOOKS = ["#9c3c34", "#3f6e52", "#36557f", "#c99a3c", "#d9ccb0", "#6e4a76", "#b0643c", "#2f4f4a", "#8c3a3a", "#5d7ea0", "#7a6046", "#c07a80"];

interface Look {
  hair: [string, string, string]; // 기본, 그림자, 하이라이트
  cloth: [string, string];
  style: "bob" | "buns" | "beanie";
  hat?: string;
}

function chibiHead(p: Px, cx: number, top: number, L: Look, face: "down" | "open" | "back") {
  const cy = top + 11;
  // 외곽선 → 피부
  p.ellipse(cx, cy, 11, 10, K.outline);
  p.ellipse(cx, cy, 10, 9, face === "back" ? L.hair[0] : K.skin);
  if (face !== "back") {
    // 턱 그림자
    p.hline(cx - 6, cy + 8, 13, K.skinShade);
    // 머리카락 윗부분 (뚜껑)
    for (let dy = -10; dy <= -1; dy++) {
      const half = Math.round(11 * Math.sqrt(1 - (dy * dy) / 110));
      p.hline(cx - half, cy + dy, half * 2 + 1, dy === -10 ? K.outline : L.hair[0]);
    }
    // 앞머리 끝 지그재그
    for (let x = cx - 10; x <= cx + 10; x++) {
      const k = (x - cx + 20) % 5;
      const len = k === 0 ? 3 : k === 1 || k === 4 ? 2 : 1;
      p.vline(x, cy - 1, len, L.hair[0]);
      p.px(x, cy - 1 + len, L.hair[1]);
    }
    // 옆머리 (단발은 길게)
    const side = L.style === "bob" ? 9 : 5;
    p.rect(cx - 11, cy - 2, 3, side, L.hair[0]);
    p.rect(cx + 9, cy - 2, 3, side, L.hair[0]);
    p.vline(cx - 9, cy - 1, side - 1, L.hair[1]);
    p.vline(cx + 9, cy - 1, side - 1, L.hair[1]);
    // 하이라이트
    p.hline(cx - 6, cy - 7, 4, L.hair[2]);
    p.hline(cx - 7, cy - 6, 2, L.hair[2]);
    // 얼굴
    if (face === "down") {
      // 내리깐 눈 (곡선)
      for (const ex of [cx - 5, cx + 3]) {
        p.px(ex, cy + 3, K.outline);
        p.px(ex + 1, cy + 4, K.outline);
        p.px(ex + 2, cy + 3, K.outline);
      }
    } else {
      for (const ex of [cx - 5, cx + 3]) {
        p.rect(ex, cy + 1, 3, 4, K.outline);
        p.px(ex + 1, cy + 1, "#ffffff");
        p.px(ex, cy + 4, "#6a4a5a");
      }
    }
    p.hline(cx - 8, cy + 5, 3, K.blush);
    p.hline(cx + 6, cy + 5, 3, K.blush);
    p.hline(cx - 1, cy + 6, 2, "#c26a62");
  } else {
    // 뒷모습: 머리카락 결
    p.hline(cx - 5, cy - 6, 5, L.hair[2]);
    for (let i = -6; i <= 6; i += 4) p.vline(cx + i, cy - 2, 8, L.hair[1]);
  }
  // 머리 모양 장식
  if (L.style === "buns") {
    for (const bx of [cx - 9, cx + 9]) {
      p.ellipse(bx, top + 2, 4, 3, K.outline);
      p.ellipse(bx, top + 2, 3, 2, L.hair[0]);
      p.px(bx - 1, top + 1, L.hair[2]);
    }
  }
  if (L.style === "beanie" && L.hat) {
    for (let dy = -11; dy <= -4; dy++) {
      const half = Math.round(12 * Math.sqrt(Math.max(0, 1 - ((dy + 3) * (dy + 3)) / 90)));
      p.hline(cx - half, cy + dy, half * 2 + 1, dy === -4 ? "#e8dcc4" : L.hat);
    }
    for (let x = cx - 10; x <= cx + 10; x += 2) p.vline(x, cy - 9, 4, "rgba(0,0,0,0.15)");
    p.ellipse(cx, cy - 13, 3, 2, "#f4ecdc");
  }
}

function chibiBody(p: Px, cx: number, top: number, L: Look, rows: number) {
  const y = top + 21;
  p.rect(cx - 9, y, 18, rows, K.outline);
  p.rect(cx - 8, y, 16, rows - 1, L.cloth[0]);
  p.rect(cx - 8, y, 3, rows - 1, L.cloth[1]);
  p.rect(cx - 3, y, 6, 2, "#f6ecd8"); // 옷깃
  p.px(cx - 1, y + 2, "#f6ecd8");
  p.px(cx, y + 2, "#f6ecd8");
}

/** 책상 뒤에 앉아 책 읽기 (정면) — 책상이 허리 아래를 가림 */
function seatedReader(p: Px, cx: number, top: number, L: Look, book: string) {
  chibiHead(p, cx, top, L, "down");
  chibiBody(p, cx, top, L, 10);
  // 펼친 책 + 손
  const by = top + 26;
  p.rect(cx - 10, by, 21, 7, K.outline);
  p.rect(cx - 9, by + 1, 9, 5, K.page);
  p.rect(cx + 1, by + 1, 9, 5, K.page);
  p.hline(cx - 8, by + 3, 6, K.pageS);
  p.hline(cx + 2, by + 3, 6, K.pageS);
  p.rect(cx - 10, by + 6, 21, 2, book);
  p.rect(cx - 12, by + 2, 3, 3, K.skin);
  p.rect(cx + 10, by + 2, 3, 3, K.skin);
}

function seatedBack(p: Px, cx: number, top: number, L: Look) {
  chibiHead(p, cx, top, L, "back");
  chibiBody(p, cx, top, L, 9);
}

function standing(p: Px, cx: number, top: number, L: Look) {
  p.ellipse(cx, top + 35, 10, 2, "rgba(30,15,10,0.3)");
  chibiHead(p, cx, top, L, "open");
  chibiBody(p, cx, top, L, 9);
  p.rect(cx - 11, top + 23, 3, 5, L.cloth[1]);
  p.rect(cx + 9, top + 23, 3, 5, L.cloth[0]);
  p.rect(cx - 11, top + 27, 3, 2, K.skin);
  p.rect(cx + 9, top + 27, 3, 2, K.skin);
  p.rect(cx - 6, top + 30, 5, 4, "#4a4058");
  p.rect(cx + 1, top + 30, 5, 4, "#4a4058");
  p.rect(cx - 7, top + 33, 6, 2, "#5a3a2a");
  p.rect(cx + 1, top + 33, 6, 2, "#5a3a2a");
}

function bookshelf(p: Px, x: number, y: number, w: number, h: number, seed: number) {
  const r = rng(seed);
  p.rect(x - 2, y - 4, w + 4, 6, K.woodM);
  p.hline(x - 2, y - 4, w + 4, K.woodH);
  p.rect(x, y + 2, w, h - 2, K.woodD);
  p.rect(x + 4, y + 4, w - 8, h - 6, K.shelfBack);
  p.rect(x, y + 2, 4, h - 2, K.wood);
  p.vline(x + 1, y + 2, h - 2, K.woodL);
  p.rect(x + w - 4, y + 2, 4, h - 2, K.wood);
  const rowH = 32;
  for (let ry = y + 4; ry + rowH <= y + h; ry += rowH) {
    // 선반 판
    p.rect(x + 4, ry + rowH - 4, w - 8, 4, K.woodM);
    p.hline(x + 4, ry + rowH - 4, w - 8, K.woodH);
    p.hline(x + 4, ry + rowH, w - 8, "rgba(0,0,0,0.4)");
    let bx = x + 6;
    while (bx < x + w - 10) {
      const t = r();
      if (t < 0.05) {
        bx += 6;
        continue;
      }
      if (t < 0.08) {
        // 작은 화분
        p.rect(bx + 1, ry + rowH - 11, 8, 7, "#b8683c");
        p.hline(bx + 1, ry + rowH - 11, 8, "#8e4c2a");
        p.ellipse(bx + 5, ry + rowH - 15, 5, 4, "#3f7a4e");
        p.px(bx + 3, ry + rowH - 17, "#6aa070");
        bx += 12;
        continue;
      }
      const bw = 4 + Math.floor(r() * 4);
      const bh = 18 + Math.floor(r() * 8);
      if (bx + bw > x + w - 6) break;
      const c = BOOKS[Math.floor(r() * BOOKS.length)];
      const top = ry + rowH - 4 - bh;
      if (t > 0.94 && bx + bh < x + w - 10) {
        // 눕혀 쌓은 책
        for (let k = 0; k < 3; k++) {
          const lc = BOOKS[Math.floor(r() * BOOKS.length)];
          p.rect(bx, ry + rowH - 9 - k * 5, bh, 5, lc);
          p.hline(bx, ry + rowH - 9 - k * 5, bh, "rgba(255,255,255,0.18)");
        }
        bx += bh + 2;
        continue;
      }
      p.rect(bx, top, bw, bh, c);
      p.vline(bx + bw - 1, top, bh, "rgba(0,0,0,0.3)");
      p.vline(bx, top, bh, "rgba(255,255,255,0.12)");
      p.hline(bx, top + 3, bw - 1, "rgba(255,230,160,0.45)");
      if (bh > 21) p.hline(bx, top + bh - 5, bw - 1, "rgba(255,230,160,0.35)");
      bx += bw;
    }
  }
}

export function renderHD(): HTMLCanvasElement {
  const c = canvas(W, H);
  const p = new Px(c.getContext("2d")!);
  const r = rng(5);

  // 벽
  p.rect(0, 0, W, 150, K.wall);
  for (let x = 0; x < W; x += 12) p.dither(x, 12, 2, 108, K.wall, K.wallShade, 0.5);
  p.rect(0, 0, W, 12, K.beam);
  p.hline(0, 12, W, K.beam2);
  // 징두리
  p.rect(0, 118, W, 32, K.woodL);
  p.hline(0, 118, W, K.woodH);
  for (let x = 8; x < W; x += 40) {
    p.rect(x, 124, 30, 20, K.woodM);
    p.rect(x + 1, 125, 28, 18, K.woodL);
  }
  p.rect(0, 146, W, 4, K.beam);

  bookshelf(p, 18, 26, 232, 124, 3);
  bookshelf(p, 390, 26, 232, 124, 9);

  // 창문 (아치) + 밤하늘 + 눈
  const wx = 266;
  const wy = 22;
  const ww = 108;
  const wh = 100;
  const rad = ww / 2;
  const inside = (x: number, y: number, inset: number) =>
    y < wy + rad ? Math.hypot(x - (wx + rad) + 0.5, y - (wy + rad) + 0.5) <= rad - inset : x >= wx + inset && x < wx + ww - inset && y < wy + wh - inset;
  for (let y = wy; y < wy + wh; y++)
    for (let x = wx; x < wx + ww; x++) {
      if (!inside(x, y, 0)) continue;
      if (!inside(x, y, 5)) p.px(x, y, inside(x, y, 2) ? K.woodM : K.woodD);
      else {
        const t = (y - wy) / wh;
        p.px(x, y, ["#131a36", "#18224a", "#1f2b5a", "#28356a", "#33427a"][Math.min(4, Math.floor(t * 5))]);
      }
    }
  // 지붕 실루엣 + 눈
  for (let x = wx + 5; x < wx + ww - 5; x++) {
    const hgt = 8 + ((Math.floor(x / 12) * 7) % 5) + (x % 12 === 6 ? 2 : 0);
    p.vline(x, wy + wh - 5 - hgt, hgt, "#0e1428");
    p.px(x, wy + wh - 5 - hgt, "#eef4ff");
    if (x % 12 === 3 && Math.floor(x / 12) % 2) p.px(x, wy + wh - 9, "#ffd27a");
  }
  // 창살
  p.rect(wx + rad - 1, wy + 5, 3, wh - 10, K.woodM);
  p.rect(wx + 5, wy + 62, ww - 10, 3, K.woodM);
  // 창턱
  p.rect(wx - 6, wy + wh - 2, ww + 12, 6, K.woodL);
  p.hline(wx - 6, wy + wh - 2, ww + 12, K.woodH);
  // 커튼
  for (const [cx0, dir] of [
    [wx - 14, 1],
    [wx + ww + 2, -1],
  ] as const) {
    for (let i = 0; i < 12; i++) {
      const len = wh + 8 - (dir > 0 ? 11 - i : i) * 2;
      p.vline(cx0 + i, wy - 4, len, i % 4 === 3 ? "#7a2e2a" : "#9a3c36");
    }
    p.rect(cx0 - 1, wy + 70, 14, 3, K.brass);
  }

  // 바닥 (뒤로 갈수록 판이 좁아짐)
  let y = 150;
  for (let row = 0; y < H; row++) {
    const hgt = 6 + Math.floor(row * 0.9);
    p.rect(0, y, W, hgt, row % 2 ? K.floor1 : K.floor2);
    p.hline(0, y, W, K.floorLine);
    p.hline(0, y + 1, W, K.floor3);
    const off = (row * 37) % 70;
    for (let x = off; x < W; x += 70) p.vline(x, y, hgt, K.floorLine);
    for (let k = 0; k < 14; k++) p.hline(Math.floor(r() * W), y + 2 + Math.floor(r() * (hgt - 3)), 3 + Math.floor(r() * 6), "rgba(90,55,30,0.35)");
    y += hgt;
  }
  p.rect(0, 150, W, 4, "rgba(20,10,5,0.35)");

  // 러그
  p.rect(200, 280, 240, 60, K.rugD);
  p.rect(204, 284, 232, 52, K.rug);
  p.rect(210, 290, 220, 1, K.rugP);
  p.rect(210, 329, 220, 1, K.rugP);
  for (let x = 230; x < 420; x += 24) p.ellipse(x, 310, 4, 3, K.rugP);

  const looks: Look[] = [
    { style: "bob", hair: ["#7a4b33", "#5a3422", "#a06a45"], cloth: ["#efe0c2", "#d4bd96"] },
    { style: "buns", hair: ["#3a3854", "#28263e", "#5c5880"], cloth: ["#6e9c78", "#547e5e"] },
    { style: "beanie", hair: ["#d6a05a", "#b07c3c", "#f0c27a"], cloth: ["#4e5e94", "#3a4874"], hat: "#d8ac44" },
    { style: "bob", hair: ["#a99bd6", "#8476b6", "#cbc0ea"], cloth: ["#e6a4a4", "#c88484"] },
  ];

  // 책상 뒤 의자 + 앉은 사람
  const ty = 214;
  for (const x of [190, 290, 350, 450]) {
    p.rect(x - 10, ty - 18, 20, 18, K.woodD);
    p.rect(x - 8, ty - 16, 16, 4, K.wood);
  }
  seatedReader(p, 190, ty - 34, looks[0], "#9c3c34");
  seatedReader(p, 290, ty - 34, looks[1], "#36557f");
  seatedReader(p, 450, ty - 34, looks[2], "#3f6e52");
  // 책상
  p.rect(150, ty, 340, 16, K.woodL);
  p.hline(150, ty, 340, K.woodH);
  p.hline(150, ty + 1, 340, K.woodH);
  for (let x = 160; x < 480; x += 26) p.hline(x, ty + 7, 10, K.woodM);
  p.rect(150, ty + 16, 340, 6, K.wood);
  p.hline(150, ty + 21, 340, K.woodD);
  p.rect(156, ty + 22, 6, 20, K.woodD);
  p.rect(478, ty + 22, 6, 20, K.woodD);
  p.rect(160, ty + 42, 320, 3, "rgba(20,10,5,0.3)");
  // 스탠드
  for (const lx of [240, 400]) {
    p.rect(lx - 7, ty + 4, 15, 3, K.brassD);
    p.rect(lx - 5, ty + 2, 11, 2, K.brass);
    p.vline(lx, ty - 12, 14, K.brass);
    p.rect(lx - 12, ty - 20, 25, 8, K.lampG);
    p.hline(lx - 10, ty - 21, 21, K.lampG);
    p.hline(lx - 11, ty - 19, 23, K.lampGL);
    p.hline(lx - 12, ty - 13, 25, "#fff0b0");
  }
  // 책상 위 머그·책 더미
  p.rect(212, ty + 2, 7, 7, "#e8dcc4");
  p.rect(219, ty + 4, 2, 3, "#e8dcc4");
  p.rect(213, ty + 3, 5, 2, "#7a4a30");
  p.rect(360, ty + 4, 22, 4, "#5d7ea0");
  p.rect(362, ty + 1, 18, 3, "#9c3c34");

  // 앞쪽(남쪽) 의자에 앉은 뒷모습
  seatedBack(p, 340, ty + 2, looks[3]);
  // 의자 등받이 (사람 허리를 가림)
  p.rect(326, ty + 22, 28, 4, K.woodD);
  p.rect(327, ty + 23, 26, 2, K.woodL);
  for (const sx of [328, 336, 344, 351]) p.rect(sx, ty + 26, 2, 12, K.wood);
  p.rect(326, ty + 38, 28, 3, K.woodD);
  p.rect(327, ty + 41, 3, 10, K.woodD);
  p.rect(350, ty + 41, 3, 10, K.woodD);

  // 서 있는 사람
  standing(p, 120, 270, { style: "buns", hair: ["#7a4b33", "#5a3422", "#a06a45"], cloth: ["#d8a848", "#b88a35"] });

  // 고양이 (러그 위, 산타 모자)
  p.ellipse(390, 318, 13, 6, "#4a2e2e");
  p.ellipse(390, 317, 12, 5, "#e8a25a");
  p.ellipse(379, 313, 6, 5, "#4a2e2e");
  p.ellipse(379, 313, 5, 4, "#e8a25a");
  p.px(376, 314, "#4a2e2e");
  p.px(381, 314, "#4a2e2e");
  p.poly([[374, 309], [384, 309], [380, 300]], "#c03a3a");
  p.hline(374, 309, 11, "#f4ecdc");
  p.ellipse(381, 300, 2, 2, "#f4ecdc");
  for (let x = 386; x < 400; x += 4) p.vline(x, 314, 4, "#c47f3e");

  // 트리 (오른쪽)
  const tx = 590;
  const tb = 300;
  p.rect(tx - 7, tb - 12, 14, 12, "#9a3a32");
  p.hline(tx - 7, tb - 8, 14, K.brass);
  for (const [top, hgt, wid] of [
    [tb - 110, 34, 22],
    [tb - 86, 38, 38],
    [tb - 58, 46, 56],
  ] as const) {
    for (let i = 0; i < hgt; i++) {
      const half = Math.max(1, Math.round(((i + 1) / hgt) * (wid / 2)));
      p.hline(tx - half, top + i, half * 2, "#2a5e3c");
      p.px(tx - half, top + i, "#1c4229");
      if (i % 4 === 2) p.hline(tx + half - 4, top + i, 3, "#3f7a4e");
    }
  }
  const lights: [number, number, string][] = [];
  for (let i = 0; i < 26; i++) {
    const ly = tb - 105 + Math.floor(r() * 95);
    const span = ((ly - (tb - 110)) / 108) * 26;
    lights.push([tx + Math.round((r() * 2 - 1) * span), ly, ["#ff6a6a", "#ffd75a", "#7ee08a", "#7ac0ff"][i % 4]]);
  }
  lights.forEach(([lx, ly, lc]) => p.rect(lx, ly, 2, 2, lc));
  p.poly([[tx, tb - 122], [tx + 5, tb - 113], [tx - 5, tb - 113]], "#ffe07a");
  for (const [gx, gw, gc] of [
    [tx - 34, 16, "#36557f"],
    [tx - 18, 12, "#9c3c34"],
    [tx + 14, 14, "#3f6e52"],
  ] as const) {
    p.rect(gx, tb - 12, gw, 12, gc);
    p.vline(gx + gw / 2, tb - 12, 12, K.brass);
    p.hline(gx, tb - 8, gw, K.brass);
  }

  // ── 밤 조명 ──
  p.night("#a29ccc", W, H);
  p.light(240, ty - 6, 110, [255, 190, 110], 0.26, 0.7);
  p.light(400, ty - 6, 110, [255, 190, 110], 0.26, 0.7);
  p.light(320, 168, 90, [120, 150, 255], 0.12, 0.55); // 창으로 들어오는 달빛
  p.light(tx, tb - 60, 56, [255, 170, 110], 0.16);
  // 빛나는 것들은 다시 밝게
  for (const lx of [240, 400]) p.hline(lx - 12, ty - 13, 25, "#fff4c8");
  lights.forEach(([lx, ly, lc]) => p.rect(lx, ly, 2, 2, lc));
  p.poly([[tx, tb - 122], [tx + 5, tb - 113], [tx - 5, tb - 113]], "#ffec9a");
  // 달 + 눈송이 (창 안쪽)
  p.ellipse(wx + 78, wy + 24, 8, 8, "#fff2b0");
  p.ellipse(wx + 82, wy + 21, 7, 7, "#18224a");
  for (let i = 0; i < 50; i++) {
    const sx = wx + 8 + Math.floor(r() * (ww - 16));
    const sy = wy + 6 + Math.floor(r() * (wh - 20));
    if (inside(sx, sy, 6)) p.rect(sx, sy, r() < 0.2 ? 2 : 1, r() < 0.2 ? 2 : 1, "#ffffff");
  }
  p.rect(wx + rad - 1, wy + 5, 3, wh - 10, "#3a2418");
  p.rect(wx + 5, wy + 62, ww - 10, 3, "#3a2418");
  return c;
}
