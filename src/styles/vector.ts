// 시안 C: 벡터 그림책. 픽셀 없이 부드러운 곡선·그라데이션·빛. 1280x720 그대로 그린다.

import { rng, canvas } from "./common";

const W = 1280;
const H = 720;

type Ctx = CanvasRenderingContext2D;

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function fillRR(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient) {
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function circle(ctx: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function glow(ctx: Ctx, x: number, y: number, r: number, rgb: string, a: number, op: GlobalCompositeOperation = "screen") {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(0.45, `rgba(${rgb},${a * 0.45})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  const prev = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = op;
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.globalCompositeOperation = prev;
}

function shadow(ctx: Ctx, blur: number, color = "rgba(60,35,20,0.35)", oy = 6) {
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetY = oy;
}
function noShadow(ctx: Ctx) {
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
}

const BOOKS = ["#b85c50", "#5e8c6a", "#557aa8", "#d9aa58", "#e8dcc4", "#8c6a9a", "#c98058", "#4e7268", "#d58a90", "#7c9ab8"];

function shelf(ctx: Ctx, x: number, y: number, w: number, h: number, seed: number) {
  const r = rng(seed);
  shadow(ctx, 24);
  fillRR(ctx, x, y, w, h, 14, "#6e4630");
  noShadow(ctx);
  fillRR(ctx, x + 14, y + 16, w - 28, h - 26, 8, "#3e281f");
  const rows = 3;
  const rowH = (h - 26) / rows;
  for (let i = 0; i < rows; i++) {
    const by = y + 16 + rowH * (i + 1);
    let bx = x + 22;
    while (bx < x + w - 40) {
      const bw = 14 + r() * 12;
      const bh = rowH * (0.62 + r() * 0.28);
      const col = BOOKS[Math.floor(r() * BOOKS.length)];
      ctx.save();
      const lean = r() < 0.08 ? 0.18 : 0;
      ctx.translate(bx, by - 8);
      ctx.rotate(lean);
      fillRR(ctx, 0, -bh, bw, bh, 4, col);
      ctx.fillStyle = "rgba(255,240,200,0.35)";
      ctx.fillRect(2, -bh + 10, bw - 4, 3);
      ctx.fillRect(2, -16, bw - 4, 2);
      ctx.restore();
      bx += bw + 2 + (lean ? 8 : 0);
      if (r() < 0.06) {
        // 작은 화분
        fillRR(ctx, bx + 4, by - 30, 22, 22, 5, "#c97a4a");
        circle(ctx, bx + 15, by - 38, 13, "#5e9c6e");
        circle(ctx, bx + 9, by - 42, 8, "#76b084");
        bx += 34;
      }
    }
    fillRR(ctx, x + 14, by - 9, w - 28, 10, 3, "#8a5a3a");
  }
}

interface Look {
  hair: string;
  hairDark: string;
  sweater: string;
  style: "bob" | "buns" | "beanie";
  hat?: string;
}

function head(ctx: Ctx, x: number, y: number, L: Look, face: "read" | "smile" | "back") {
  const R = 38;
  shadow(ctx, 10, "rgba(60,35,20,0.25)", 4);
  if (L.style === "buns") {
    circle(ctx, x - 30, y - 30, 15, L.hair);
    circle(ctx, x + 30, y - 30, 15, L.hair);
  }
  // 뒷머리 (단발은 턱까지)
  ctx.beginPath();
  ctx.ellipse(x, y + (L.style === "bob" ? 6 : -2), R + 4, R + (L.style === "bob" ? 4 : -2), 0, 0, Math.PI * 2);
  ctx.fillStyle = L.hair;
  ctx.fill();
  noShadow(ctx);
  if (face === "back") {
    ctx.strokeStyle = L.hairDark;
    ctx.lineWidth = 3;
    for (const dx of [-14, 0, 14]) {
      ctx.beginPath();
      ctx.moveTo(x + dx, y - 24);
      ctx.quadraticCurveTo(x + dx * 1.3, y + 6, x + dx * 1.1, y + 30);
      ctx.stroke();
    }
    return;
  }
  // 얼굴
  circle(ctx, x, y + 6, R - 4, "#fbdcc6");
  // 앞머리
  ctx.beginPath();
  ctx.moveTo(x - R - 2, y + 4);
  ctx.bezierCurveTo(x - R, y - R - 10, x + R, y - R - 10, x + R + 2, y + 4);
  ctx.quadraticCurveTo(x + 18, y - 6, x + 8, y + 2);
  ctx.quadraticCurveTo(x - 2, y - 10, x - 10, y + 2);
  ctx.quadraticCurveTo(x - 20, y - 8, x - R - 2, y + 4);
  ctx.fillStyle = L.hair;
  ctx.fill();
  // 머리 윤기
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(x - 6, y - 8, 26, Math.PI * 1.15, Math.PI * 1.45);
  ctx.stroke();
  if (L.style === "beanie" && L.hat) {
    ctx.beginPath();
    ctx.ellipse(x, y - 16, R + 6, R - 6, 0, Math.PI, Math.PI * 2);
    ctx.fillStyle = L.hat;
    ctx.fill();
    fillRR(ctx, x - R - 6, y - 22, (R + 6) * 2, 14, 7, "#f2e6cc");
    circle(ctx, x, y - 60, 10, "#fbf3e2");
  }
  // 눈
  ctx.strokeStyle = "#4a2e2e";
  ctx.lineWidth = 3.5;
  if (face === "read") {
    for (const ex of [x - 14, x + 14]) {
      ctx.beginPath();
      ctx.arc(ex, y + 12, 6, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
  } else {
    for (const ex of [x - 14, x + 14]) {
      circle(ctx, ex, y + 10, 5.5, "#4a2e2e");
      circle(ctx, ex - 2, y + 8, 2, "#ffffff");
    }
    ctx.beginPath();
    ctx.arc(x, y + 22, 5, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }
  // 볼
  for (const bx of [x - 24, x + 24]) {
    ctx.beginPath();
    ctx.ellipse(bx, y + 22, 8, 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(240,130,130,0.45)";
    ctx.fill();
  }
}

function seatedReader(ctx: Ctx, x: number, tableY: number, L: Look) {
  // 몸
  shadow(ctx, 12, "rgba(60,35,20,0.25)");
  fillRR(ctx, x - 34, tableY - 50, 68, 70, 26, L.sweater);
  noShadow(ctx);
  fillRR(ctx, x - 12, tableY - 50, 24, 10, 5, "#fbf3e2");
  head(ctx, x, tableY - 92, L, "read");
}

/** 책상 위에 펼친 책 + 손 (책상을 그린 다음에) */
function readerBook(ctx: Ctx, x: number, tableY: number, cover: string) {
  shadow(ctx, 8, "rgba(60,35,20,0.3)", 3);
  ctx.save();
  ctx.translate(x, tableY + 6);
  fillRR(ctx, -46, -10, 92, 30, 6, cover);
  fillRR(ctx, -42, -14, 40, 28, 4, "#fffaf0");
  fillRR(ctx, 2, -14, 40, 28, 4, "#fffaf0");
  noShadow(ctx);
  ctx.fillStyle = "rgba(120,100,80,0.25)";
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(-36, -8 + i * 6, 28, 2);
    ctx.fillRect(8, -8 + i * 6, 28, 2);
  }
  circle(ctx, -48, 0, 9, "#fbdcc6");
  circle(ctx, 48, 0, 9, "#fbdcc6");
  ctx.restore();
}

export function renderVector(): HTMLCanvasElement {
  const c = canvas(W, H);
  const ctx = c.getContext("2d")!;
  const r = rng(77);

  // 벽
  const wall = ctx.createLinearGradient(0, 0, 0, 380);
  wall.addColorStop(0, "#e9d9bb");
  wall.addColorStop(1, "#dcc7a2");
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, W, 380);
  ctx.fillStyle = "rgba(180,150,110,0.18)";
  for (let x = 20; x < W; x += 36) for (let y = 50; y < 320; y += 36) circle(ctx, x + ((y / 36) % 2) * 18, y, 3, "rgba(180,150,110,0.25)");
  fillRR(ctx, -10, -10, W + 20, 46, 0, "#5a3a28");

  // 창문 (밤, 눈)
  const wx = 540;
  const wy = 60;
  const ww = 200;
  const wh = 250;
  shadow(ctx, 20);
  ctx.beginPath();
  ctx.moveTo(wx - 14, wy + wh + 10);
  ctx.lineTo(wx - 14, wy + ww / 2);
  ctx.arc(wx + ww / 2, wy + ww / 2, ww / 2 + 14, Math.PI, 0);
  ctx.lineTo(wx + ww + 14, wy + wh + 10);
  ctx.closePath();
  ctx.fillStyle = "#7a5034";
  ctx.fill();
  noShadow(ctx);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(wx, wy + wh);
  ctx.lineTo(wx, wy + ww / 2);
  ctx.arc(wx + ww / 2, wy + ww / 2, ww / 2, Math.PI, 0);
  ctx.lineTo(wx + ww, wy + wh);
  ctx.closePath();
  ctx.clip();
  const sky = ctx.createLinearGradient(0, wy, 0, wy + wh);
  sky.addColorStop(0, "#141c3c");
  sky.addColorStop(1, "#3c4c80");
  ctx.fillStyle = sky;
  ctx.fillRect(wx, wy, ww, wh);
  glow(ctx, wx + 140, wy + 60, 70, "255,240,190", 0.35);
  circle(ctx, wx + 140, wy + 60, 20, "#fff3c0");
  circle(ctx, wx + 150, wy + 52, 18, "#18204a");
  for (let i = 0; i < 26; i++) circle(ctx, wx + r() * ww, wy + r() * 160, 1.2, "rgba(255,246,200,0.8)");
  // 지붕들 + 쌓인 눈 + 불빛
  for (let i = 0; i < 6; i++) {
    const hx = wx - 10 + i * 40;
    const hy = wy + wh - 40 - r() * 20;
    ctx.fillStyle = "#0f1630";
    ctx.beginPath();
    ctx.moveTo(hx, wy + wh);
    ctx.lineTo(hx, hy + 14);
    ctx.lineTo(hx + 20, hy);
    ctx.lineTo(hx + 40, hy + 14);
    ctx.lineTo(hx + 40, wy + wh);
    ctx.fill();
    ctx.strokeStyle = "#f4f8ff";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(hx + 2, hy + 13);
    ctx.lineTo(hx + 20, hy + 1);
    ctx.lineTo(hx + 38, hy + 13);
    ctx.stroke();
    if (r() < 0.7) fillRR(ctx, hx + 15, hy + 22, 9, 11, 2, "#ffd27a");
  }
  for (let i = 0; i < 60; i++) {
    const s = 1.5 + r() * 3;
    circle(ctx, wx + r() * ww, wy + r() * wh, s, `rgba(255,255,255,${0.6 + r() * 0.4})`);
  }
  ctx.restore();
  // 창살
  fillRR(ctx, wx + ww / 2 - 5, wy + 4, 10, wh - 4, 4, "#7a5034");
  fillRR(ctx, wx, wy + 150, ww, 9, 4, "#7a5034");
  // 커튼
  for (const [cx0, dir] of [
    [wx - 70, 1],
    [wx + ww + 12, -1],
  ] as const) {
    const g = ctx.createLinearGradient(cx0, 0, cx0 + 58, 0);
    g.addColorStop(0, "#9a3c36");
    g.addColorStop(0.5, "#c0544a");
    g.addColorStop(1, "#8a3430");
    ctx.fillStyle = g;
    shadow(ctx, 16);
    ctx.beginPath();
    ctx.moveTo(cx0, wy - 20);
    ctx.lineTo(cx0 + 58, wy - 20);
    ctx.quadraticCurveTo(cx0 + 29 + dir * 26, wy + 170, cx0 + 29 + dir * 6, wy + 300);
    ctx.lineTo(cx0 + 29 - dir * 30, wy + 300);
    ctx.quadraticCurveTo(cx0 + 29 - dir * 10, wy + 160, cx0, wy - 20);
    ctx.fill();
    noShadow(ctx);
    fillRR(ctx, cx0 + 10, wy + 170, 40, 10, 5, "#e0b54a");
  }

  shelf(ctx, 40, 52, 440, 300, 4);
  shelf(ctx, 800, 52, 440, 300, 12);

  // 징두리 + 바닥
  fillRR(ctx, -10, 330, W + 20, 60, 0, "#a8744f");
  for (let x = 20; x < W; x += 120) fillRR(ctx, x, 344, 100, 34, 6, "#b9845c");
  const floor = ctx.createLinearGradient(0, 390, 0, H);
  floor.addColorStop(0, "#b48356");
  floor.addColorStop(1, "#c99a68");
  ctx.fillStyle = floor;
  ctx.fillRect(0, 390, W, H - 390);
  ctx.strokeStyle = "rgba(120,80,45,0.35)";
  ctx.lineWidth = 2;
  for (let y = 410, k = 0; y < H; y += 26 + k * 3, k++) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  // 러그
  shadow(ctx, 10, "rgba(60,35,20,0.2)", 2);
  ctx.beginPath();
  ctx.ellipse(640, 640, 330, 62, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#4f7d5c";
  ctx.fill();
  noShadow(ctx);
  ctx.beginPath();
  ctx.ellipse(640, 640, 300, 48, 0, 0, Math.PI * 2);
  ctx.strokeStyle = "#e3cfa2";
  ctx.lineWidth = 4;
  ctx.setLineDash([10, 12]);
  ctx.stroke();
  ctx.setLineDash([]);

  const looks: Look[] = [
    { style: "bob", hair: "#7a4b33", hairDark: "#5a3422", sweater: "#efe0c2" },
    { style: "buns", hair: "#3d3a58", hairDark: "#2a2840", sweater: "#78a582" },
    { style: "beanie", hair: "#d9a35b", hairDark: "#b47f3e", sweater: "#566aa6", hat: "#e0b54a" },
    { style: "bob", hair: "#a99bd6", hairDark: "#8476b6", sweater: "#e7a6a6" },
  ];

  // 책상 뒤 사람들
  const ty = 470;
  seatedReader(ctx, 360, ty, looks[0]);
  seatedReader(ctx, 640, ty, looks[1]);
  seatedReader(ctx, 920, ty, looks[2]);
  // 책상
  shadow(ctx, 30, "rgba(60,35,20,0.35)", 14);
  fillRR(ctx, 230, ty, 820, 40, 14, "#a8744f");
  noShadow(ctx);
  fillRR(ctx, 230, ty, 820, 12, 8, "#c48e62");
  fillRR(ctx, 260, ty + 36, 22, 80, 6, "#6e4630");
  fillRR(ctx, 998, ty + 36, 22, 80, 6, "#6e4630");
  readerBook(ctx, 360, ty, "#b85c50");
  readerBook(ctx, 640, ty, "#557aa8");
  readerBook(ctx, 920, ty, "#5e8c6a");
  // 스탠드
  for (const lx of [500, 780]) {
    fillRR(ctx, lx - 24, ty - 6, 48, 10, 5, "#c9a050");
    fillRR(ctx, lx - 3, ty - 50, 6, 46, 3, "#c9a050");
    ctx.beginPath();
    ctx.moveTo(lx - 44, ty - 46);
    ctx.quadraticCurveTo(lx, ty - 80, lx + 44, ty - 46);
    ctx.closePath();
    ctx.fillStyle = "#3f7a52";
    ctx.fill();
    fillRR(ctx, lx - 44, ty - 50, 88, 8, 4, "#fff0b8");
  }
  // 머그
  fillRR(ctx, 860, ty - 30, 28, 32, 6, "#f2e6cc");
  ctx.strokeStyle = "#f2e6cc";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(890, ty - 14, 8, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();

  // 앞쪽 뒷모습
  shadow(ctx, 12, "rgba(60,35,20,0.25)");
  fillRR(ctx, 640 - 36, ty + 70, 72, 70, 26, looks[3].sweater);
  noShadow(ctx);
  head(ctx, 640, ty + 40, looks[3], "back");
  fillRR(ctx, 640 - 46, ty + 110, 92, 16, 8, "#7a5034");

  // 서 있는 사람
  const sx = 150;
  const sy = 560;
  ctx.beginPath();
  ctx.ellipse(sx, sy + 92, 40, 10, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(60,35,20,0.25)";
  ctx.fill();
  fillRR(ctx, sx - 22, sy + 50, 18, 40, 9, "#4a4058");
  fillRR(ctx, sx + 4, sy + 50, 18, 40, 9, "#4a4058");
  shadow(ctx, 10, "rgba(60,35,20,0.25)");
  fillRR(ctx, sx - 34, sy - 10, 68, 70, 26, "#d9a94a");
  noShadow(ctx);
  head(ctx, sx, sy - 48, { style: "buns", hair: "#7a4b33", hairDark: "#5a3422", sweater: "#d9a94a" }, "smile");

  // 고양이 + 산타 모자
  shadow(ctx, 8, "rgba(60,35,20,0.3)", 3);
  ctx.beginPath();
  ctx.ellipse(820, 640, 52, 26, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#e8a25a";
  ctx.fill();
  circle(ctx, 780, 620, 24, "#e8a25a");
  noShadow(ctx);
  ctx.strokeStyle = "#4a2e2e";
  ctx.lineWidth = 3;
  for (const ex of [772, 790]) {
    ctx.beginPath();
    ctx.arc(ex, 622, 5, Math.PI * 0.1, Math.PI * 0.9);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(760, 604);
  ctx.quadraticCurveTo(775, 560, 812, 580);
  ctx.lineTo(800, 606);
  ctx.closePath();
  ctx.fillStyle = "#c63a3a";
  ctx.fill();
  fillRR(ctx, 756, 598, 50, 12, 6, "#fbf3e2");
  circle(ctx, 814, 580, 8, "#fbf3e2");

  // 트리
  const tx = 1160;
  const tb = 600;
  fillRR(ctx, tx - 26, tb - 40, 52, 44, 8, "#b8423a");
  for (const [top, hw, hh] of [
    [tb - 330, 60, 110],
    [tb - 250, 95, 120],
    [tb - 160, 130, 130],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(tx, top);
    ctx.quadraticCurveTo(tx - hw * 0.4, top + hh * 0.6, tx - hw, top + hh);
    ctx.quadraticCurveTo(tx, top + hh + 18, tx + hw, top + hh);
    ctx.quadraticCurveTo(tx + hw * 0.4, top + hh * 0.6, tx, top);
    ctx.fillStyle = "#2f6a46";
    ctx.fill();
  }
  const lights: [number, number, string][] = [];
  for (let i = 0; i < 30; i++) {
    const ly = tb - 300 + r() * 270;
    const span = ((ly - (tb - 330)) / 300) * 120;
    lights.push([tx + (r() * 2 - 1) * span, ly, ["255,110,110", "255,215,90", "126,224,138", "122,192,255"][i % 4]]);
  }
  for (const [lx, ly, rgb] of lights) {
    glow(ctx, lx, ly, 16, rgb, 0.6);
    circle(ctx, lx, ly, 4, `rgb(${rgb})`);
  }
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 ? 9 : 22;
    ctx.lineTo(tx + Math.cos(a) * rad, tb - 336 + Math.sin(a) * rad);
  }
  ctx.fillStyle = "#ffe07a";
  ctx.fill();
  glow(ctx, tx, tb - 336, 60, "255,224,122", 0.5);
  for (const [gx, gw, gc] of [
    [tx - 120, 60, "#557aa8"],
    [tx - 60, 44, "#c63a3a"],
  ] as const) {
    shadow(ctx, 8);
    fillRR(ctx, gx, tb - 44, gw, 46, 6, gc);
    noShadow(ctx);
    ctx.fillStyle = "#e0b54a";
    ctx.fillRect(gx + gw / 2 - 4, tb - 44, 8, 46);
    ctx.fillRect(gx, tb - 26, gw, 8);
  }

  // 밤 분위기 + 빛
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = "#c2bce0";
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = "source-over";
  // 따뜻한 빛: 넓게는 색만 입히고(soft-light), 램프 가까이만 살짝 밝게
  for (const lx of [500, 780]) {
    glow(ctx, lx, ty - 30, 380, "255,190,110", 0.55, "soft-light");
    glow(ctx, lx, ty - 30, 150, "255,210,140", 0.16);
  }
  glow(ctx, 640, 300, 260, "120,150,255", 0.25, "soft-light");
  glow(ctx, tx, tb - 170, 220, "255,170,110", 0.35, "soft-light");
  // 비네트
  const v = ctx.createRadialGradient(W / 2, H / 2, 300, W / 2, H / 2, 820);
  v.addColorStop(0, "rgba(20,10,30,0)");
  v.addColorStop(1, "rgba(20,10,30,0.45)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
  // 종이 결
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = `rgba(${r() < 0.5 ? "255,240,220" : "40,20,10"},0.03)`;
    ctx.fillRect(r() * W, r() * H, 2, 2);
  }
  // 램프 갓 아래 밝은 줄 다시
  for (const lx of [500, 780]) fillRR(ctx, lx - 44, ty - 50, 88, 8, 4, "#fff4c8");
  return c;
}
