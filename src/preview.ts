// 픽셀 시안 보드 (개발용): HD 열람실 장면 + 미니미 시트 + 창밖 날씨 격자.
// 열람실 장면은 실제 게임의 Scene 을 그대로 써서 화면과 같다. 공유 이미지(og.png)도 여기서 만든다.
// 주소 뒤 ?season=none&weather=clear&hour=21 처럼 계절·날씨·시각을 바꿀 수 있다.

import "galmuri/dist/galmuri.css";
import { Painter } from "./art/pixel";
import { VARIANTS, lookToVariant } from "./art/minimi";
import { hdMinimi, type HdPose, type HdFrame } from "./art/hd/chars";
import { windowMaskHD, windowOverlayHD, WIN } from "./art/hd/room";
import { canvas } from "./art/hd/px";
import { Scene } from "./game/scene";
import { Avatar } from "./game/avatar";
import { SEATS } from "./game/world";
import { renderPreviewWav } from "./audio/lofi";
import { drawSky, type Weather } from "./art/sky";
import type { Status } from "./art/icons";

const ROOM_SCALE = 3;

function renderRoom() {
  const scene = new Scene();
  const people: Avatar[] = [];
  const sit = (seatId: string, look: Parameters<typeof lookToVariant>[0], status: Status, name: string) => {
    const a = new Avatar(seatId, name, lookToVariant(look, name));
    a.sit(SEATS.find((s) => s.id === seatId)!);
    a.status = status;
    people.push(a);
    return a;
  };
  const me = sit("t1n1", { style: 0, hair: 0, cloth: 0 }, "reading", "조용한 책갈피");
  sit("t1n4", { style: 1, hair: 1, cloth: 1 }, "studying", "포근한 연필");
  sit("t2n2", { style: 2, hair: 2, cloth: 2 }, "music", "졸린 부엉이");
  sit("t2s3", { style: 0, hair: 3, cloth: 3 }, "reading", "작은 책벌레");
  sit("t1s2", { style: 2, hair: 1, cloth: 4 }, "tea", "다정한 찻잔");
  // 라운지
  sit("la1", { style: 1, hair: 4, cloth: 2 }, "reading", "느린 고양이");
  sit("ls2", { style: 0, hair: 2, cloth: 1 }, "tea", "따뜻한 머그");
  sit("ls3", { style: 2, hair: 0, cloth: 3 }, "music", "잔잔한 파도");
  sit("lb1", { style: 1, hair: 1, cloth: 5 }, "tea", "포근한 담요");
  // 오래 앉은 사람: 책탑
  me.satAt = performance.now() - 45 * 60_000;
  people[1].satAt = performance.now() - 25 * 60_000;
  people[3].satAt = performance.now() - 70 * 60_000;
  const walker = new Avatar("w1", "느긋한 구름", lookToVariant({ style: 1, hair: 0, cloth: 5 }));
  walker.placeAt(78, 150);
  walker.facing = "back";
  people.push(walker);
  const doorway = new Avatar("w3", "가벼운 발걸음", lookToVariant({ style: 2, hair: 3, cloth: 0 }));
  doorway.placeAt(324, 132);
  doorway.facing = "right";
  people.push(doorway);
  const visitor = new Avatar("w2", "수줍은 별빛", lookToVariant({ style: 0, hair: 4, cloth: 4 }));
  visitor.placeAt(250, 168);
  visitor.facing = "front";
  people.push(visitor);
  scene.draw(people, me);
  (window as unknown as { __roomArt: HTMLCanvasElement }).__roomArt = scene.canvas; // 공유 이미지용 (이름표 없음)

  const view = document.getElementById("room") as HTMLCanvasElement;
  view.width = scene.canvas.width * ROOM_SCALE;
  view.height = scene.canvas.height * ROOM_SCALE;
  const ctx = view.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(scene.canvas, 0, 0, view.width, view.height);
}

/** 미니미 시트: 꾸미기 4가지 × 자세·걸음 */
function renderSheet() {
  const S = 5;
  const poses: [HdPose, HdFrame, string][] = [
    ["front", 0, "정면"], ["front", 1, "걸음1"], ["front", 2, "걸음2"], ["back", 0, "뒷모습"], ["back", 1, "걸음"],
    ["side", 0, "옆"], ["side", 1, "걸음"], ["sit", 0, "앉아 읽기"], ["sitBack", 0, "앉은 뒤"],
  ];
  const looks = [VARIANTS[0], lookToVariant({ style: 1, hair: 1, cloth: 1 }), lookToVariant({ style: 2, hair: 2, cloth: 2 }), lookToVariant({ style: 0, hair: 4, cloth: 3 })];
  const cellW = 32;
  const cellH = 38;
  const top = 12;
  const art = canvas(poses.length * cellW + 6, top + looks.length * cellH);
  const p = new Painter(art.getContext("2d")!);
  p.rect(0, 0, art.width, art.height, "#e8dcc0");
  looks.forEach((v, row) => {
    poses.forEach(([pose, frame], col) => {
      const x = 6 + col * cellW;
      const y = top + row * cellH;
      p.rect(x, y + 33, 26, 2, "rgba(60,40,30,0.15)");
      p.blit(hdMinimi(v, pose, false, frame), x, y + (pose.startsWith("sit") ? 5 : 1));
    });
  });
  const view = document.getElementById("sheet") as HTMLCanvasElement;
  view.width = art.width * S;
  view.height = art.height * S;
  const ctx = view.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(art, 0, 0, view.width, view.height);
  ctx.fillStyle = "#5a3a2e";
  ctx.font = "24px Galmuri11";
  ctx.textAlign = "center";
  poses.forEach(([, , label], col) => ctx.fillText(label, (6 + col * cellW + 13) * S, 9 * S));
}

/** 창밖 날씨 격자: 가로 = 시간대, 세로 = 날씨 */
function renderSky() {
  const S = 3;
  const hours: [number, string][] = [[6.5, "새벽"], [12, "낮"], [18, "노을"], [22, "밤"]];
  const weathers: [Weather, string][] = [["clear", "맑음"], ["cloudy", "흐림"], ["rain", "비"], ["snow", "눈"]];
  const pad = 8;
  const fw = WIN.w + 12;
  const fh = WIN.h + 8;
  const cellW = fw + pad;
  const cellH = fh + pad;
  const left = 30;
  const top = 14;
  const art = canvas(left + hours.length * cellW, top + weathers.length * cellH);
  const p = new Painter(art.getContext("2d")!);
  p.rect(0, 0, art.width, art.height, "#2a1e22");
  const mask = windowMaskHD();
  const overlay = windowOverlayHD();
  const tmp = canvas(WIN.w, WIN.h);
  const tp = new Painter(tmp.getContext("2d")!);
  weathers.forEach(([w], row) =>
    hours.forEach(([h], col) => {
      tp.ctx.globalCompositeOperation = "source-over";
      tp.ctx.clearRect(0, 0, WIN.w, WIN.h);
      drawSky(tp, { hour: h, weather: w, prev: w, mix: 1, whiteChristmas: false }, 23456, WIN.w, WIN.h);
      tp.ctx.globalCompositeOperation = "destination-in";
      tp.ctx.drawImage(mask, 0, 0);
      tp.ctx.globalCompositeOperation = "source-over";
      const x = left + col * cellW;
      const y = top + row * cellH;
      p.blit(tmp, x + 6, y);
      p.ctx.drawImage(overlay, WIN.x - 6, WIN.y, fw, fh, x, y, fw, fh);
    }),
  );
  const view = document.getElementById("sky") as HTMLCanvasElement;
  view.width = art.width * S;
  view.height = art.height * S;
  const ctx = view.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(art, 0, 0, view.width, view.height);
  ctx.fillStyle = "#f6ecd6";
  ctx.font = "24px Galmuri11";
  ctx.textAlign = "center";
  hours.forEach(([, label], col) => ctx.fillText(label, (left + col * cellW + fw / 2) * S, 10 * S));
  ctx.textAlign = "left";
  weathers.forEach(([, label], row) => ctx.fillText(label, 4 * S, (top + row * cellH + fh / 2) * S));
}

// 개발용: lofi 미리듣기 파일 만들기 (scripts/lofi-preview.mjs 가 부름)
(window as unknown as { renderLofi: unknown }).renderLofi = async (seconds: number, song?: number) => {
  const bytes = await renderPreviewWav(seconds, 20261130, song);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};

async function main() {
  await Promise.all(["24px Galmuri11"].map((f) => document.fonts.load(f, "가나다")));
  renderRoom();
  renderSheet();
  renderSky();
  (window as unknown as { __ready: boolean }).__ready = true;
}

main().catch((e) => {
  document.body.insertAdjacentHTML("beforeend", `<pre style="color:red">${String(e?.stack ?? e)}</pre>`);
  throw e;
});
