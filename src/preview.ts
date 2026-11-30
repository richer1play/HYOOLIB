// 픽셀 시안 보드: 미니미 시트 + 열람실 장면.
// 실제 서비스 화면이 아니라 그림체를 확인하기 위한 페이지.

import "galmuri/dist/galmuri.css";
import { Painter } from "./art/pixel";
import { VARIANTS, minimi, openBook, type Variant, type Pose } from "./art/minimi";
import { drawBubble, type Status } from "./art/icons";
import {
  ROOM_W, ROOM_H, TABLES, SEATS, drawRoomBack, tableTop, bankerLamp, lampGlow,
  chairBack, chairFront, cat,
} from "./art/room";
import { C } from "./art/palette";

const SCALE = 4;

interface Person {
  v: Variant;
  me?: boolean;
  status?: Status;
}

/** 장면 배치: 좌석 id → 앉은 사람 */
const seated: Record<string, Person> = {
  t1n1: { v: VARIANTS[0], me: true, status: "reading" },
  t1n4: { v: VARIANTS[1], status: "studying" },
  t2n2: { v: VARIANTS[2], status: "music" },
  t2s3: { v: VARIANTS[3], status: "reading" },
  t1s2: { v: { ...VARIANTS[2], id: "owl2", hair: ["#3d3a55", "#2a2840", "#5f5b80"], hat: ["#7fae6a", "#5e8c4a"] }, status: "tea" },
};

/** 서 있는 사람 */
const standing: { p: Person; x: number; y: number; pose: Pose }[] = [
  { p: { v: { ...VARIANTS[1], id: "pencil2", cloth: ["#d9a94a", "#b88a35"], hair: ["#7a4b33", "#5c3524", "#a06a45"] } }, x: 78, y: 150, pose: "back" },
  { p: { v: { ...VARIANTS[0], id: "bm2", hair: ["#2a2840", "#1d1b30", "#4a4670"], cloth: ["#8a5a8c", "#6c446e"] } }, x: 246, y: 160, pose: "front" },
];

interface Label {
  text: string;
  x: number; // 방 좌표
  y: number;
  me?: boolean;
}

function drawScene(p: Painter): Label[] {
  const labels: Label[] = [];
  drawRoomBack(p);

  TABLES.forEach((t, ti) => {
    const seats = SEATS.filter((s) => s.table === ti);
    // 북쪽: 의자 → 사람 → 책상 → 책
    for (const s of seats.filter((s) => s.side === "north")) {
      const who = seated[s.id];
      if (!who) p.blit(chairBack(), s.x - 6, t.y - 8);
      else p.blit(minimi(who.v, "sit"), s.x - 8, t.y - 16);
    }
    tableTop(p, t);
    for (const s of seats.filter((s) => s.side === "north")) {
      const who = seated[s.id];
      if (who) p.blit(openBook(who.v), s.x - 6, t.y + 1);
    }
    bankerLamp(p, t.x + t.w / 2, t.y + 5);
    // 남쪽: 사람(뒷모습) → 의자 등받이
    for (const s of seats.filter((s) => s.side === "south")) {
      const who = seated[s.id];
      if (!who) {
        p.blit(chairFront(), s.x - 6, t.y + 14);
        continue;
      }
      p.blit(minimi(who.v, "sitBack"), s.x - 8, t.y - 1);
      p.blit(chairBack(), s.x - 6, t.y + 11);
    }
  });

  p.blit(cat(), 196, 152);

  for (const s of standing) p.blit(minimi(s.p.v, s.pose), s.x - 8, s.y - 20);

  for (const t of TABLES) lampGlow(p, t.x + t.w / 2, t.y - 4);

  // 말풍선 + 이름표 위치
  for (const s of SEATS) {
    const who = seated[s.id];
    if (!who) continue;
    const headTop = s.side === "north" ? TABLES[s.table].y - 16 : TABLES[s.table].y - 1;
    if (who.status) drawBubble(p, who.status, s.x, headTop + 1);
    // 이름표는 실제 화면에선 눌렀을 때만 보이게 할 예정. 시안에선 정면 좌석만 표시.
    if (s.side === "south") continue;
    labels.push({ text: who.me ? `나 · ${who.v.nickname}` : who.v.nickname, x: s.x, y: headTop - 11, me: who.me });
  }
  return labels;
}

function drawLabels(ctx: CanvasRenderingContext2D, labels: Label[]) {
  ctx.font = "20px Galmuri9";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  for (const l of labels) {
    const x = l.x * SCALE;
    const y = l.y * SCALE;
    const w = Math.ceil(ctx.measureText(l.text).width) + 16;
    ctx.fillStyle = l.me ? "rgba(255, 246, 220, 0.95)" : "rgba(42, 30, 34, 0.72)";
    ctx.fillRect(x - w / 2, y - 22, w, 28);
    ctx.fillStyle = l.me ? "#7a3b30" : "#fff6e6";
    ctx.fillText(l.text, x, y);
  }
}

function drawSigns(ctx: CanvasRenderingContext2D) {
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = "32px Galmuri7";
  ctx.fillStyle = "#7a3b30";
  ctx.fillText("신간", 38 * SCALE, 136 * SCALE);
}

function renderRoom() {
  const art = document.createElement("canvas");
  art.width = ROOM_W;
  art.height = ROOM_H;
  const p = new Painter(art.getContext("2d")!);
  const labels = drawScene(p);

  const view = document.getElementById("room") as HTMLCanvasElement;
  view.width = ROOM_W * SCALE;
  view.height = ROOM_H * SCALE;
  const ctx = view.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(art, 0, 0, view.width, view.height);
  drawSigns(ctx);
  drawLabels(ctx, labels);
}

function renderSheet() {
  const S = 6;
  const poses: { pose: Pose; label: string }[] = [
    { pose: "front", label: "정면" },
    { pose: "back", label: "뒷모습" },
    { pose: "sit", label: "앉아서 읽기" },
    { pose: "sitBack", label: "앉은 뒷모습" },
  ];
  const cellW = 30;
  const cellH = 34;
  const left = 34;
  const top = 18;
  const w = left + poses.length * cellW;
  const h = top + VARIANTS.length * cellH + 4;

  const art = document.createElement("canvas");
  art.width = w;
  art.height = h;
  const p = new Painter(art.getContext("2d")!);
  p.rect(0, 0, w, h, "#f6ecd6");

  VARIANTS.forEach((v, row) => {
    poses.forEach(({ pose }, col) => {
      const x = left + col * cellW + 7;
      const y = top + row * cellH + 6;
      p.rect(x - 3, y + 21, 22, 2, "rgba(60,40,30,0.15)");
      p.blit(minimi(v, pose), x, y + (pose.startsWith("sit") ? 4 : 0));
      if (pose === "sit") {
        p.rect(x - 4, y + 19, 24, 5, C.woodLight);
        p.hline(x - 4, y + 19, 24, C.woodHighlight);
        p.blit(openBook(v), x + 2, y + 18);
      }
    });
  });

  const view = document.getElementById("sheet") as HTMLCanvasElement;
  view.width = w * S;
  view.height = h * S;
  const ctx = view.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(art, 0, 0, view.width, view.height);

  ctx.fillStyle = "#5a3a2e";
  ctx.font = "24px Galmuri11";
  ctx.textAlign = "center";
  poses.forEach(({ label }, col) => ctx.fillText(label, (left + col * cellW + 15) * S, 12 * S));
  ctx.textAlign = "left";
  ctx.font = "22px Galmuri11";
  VARIANTS.forEach((v, row) => {
    const y = (top + row * cellH + 16) * S;
    ctx.fillText(v.nickname.split(" ")[0], 4 * S, y);
    ctx.fillText(v.nickname.split(" ")[1], 4 * S, y + 28);
  });
}

async function main() {
  await Promise.all(["20px Galmuri9", "24px Galmuri11", "32px Galmuri7"].map((f) => document.fonts.load(f, "가나다")));
  renderSheet();
  renderRoom();
  (window as unknown as { __ready: boolean }).__ready = true;
}

main().catch((e) => {
  document.body.insertAdjacentHTML("beforeend", `<pre style="color:red">${String(e?.stack ?? e)}</pre>`);
  throw e;
});
