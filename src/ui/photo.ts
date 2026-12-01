// 사진 남기기: 지금 열람실 장면(이름표 없이)을 두 배로 키우고 아래에 한 줄 띠를 붙인다.
// 이름표를 빼는 건 다른 사람의 별명이 사진에 남지 않게 하려는 것.

import { READ_ART_W } from "../art/hd/px";

const BAND = 88; // 아래 띠: 장소·날짜 한 줄 + 주소 한 줄

export function photoCaption(room: number, place: string, d = new Date()): string {
  const h = d.getHours();
  const part = h < 5 ? "새벽" : h < 11 ? "아침" : h < 17 ? "낮" : h < 20 ? "저녁" : "밤";
  return `휴앤서관 ${room}관 ${place} · ${d.getMonth() + 1}월 ${d.getDate()}일 ${part}`;
}

/** zone: 지금 있는 공간만 잘라서 찍는다 (열람실 0~480, 라운지 480~840, HD 좌표) */
export function makePhoto(art: HTMLCanvasElement, caption: string, zone: "reading" | "lounge" = "reading"): Promise<Blob> {
  const sx = zone === "reading" ? 0 : READ_ART_W;
  const sw = zone === "reading" ? READ_ART_W : art.width - READ_ART_W;
  const W = sw * 2;
  const H = art.height * 2;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H + BAND;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#141a30";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(art, sx, 0, sw, art.height, 0, 0, W, H);
  ctx.font = "24px Galmuri11";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffd98c";
  ctx.fillText(caption, 24, H + 28);
  ctx.fillStyle = "#aab3cf";
  ctx.fillText(location.host, 24, H + 62);
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("사진을 만들지 못했어요"))), "image/png"));
}

export function photoFileName(d = new Date(), kind = ""): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `hyoolib${kind ? "-" + kind : ""}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.png`;
}

/** 필사 노트: 공책 한 장에 옮겨 적은 시, 날짜, 휴앤서관 */
export function makeCopyNote(title: string, author: string, lines: { text: string; gap: boolean }[], d = new Date()): Promise<Blob> {
  const LH = 40;
  const LEFT = 88;
  const probe = document.createElement("canvas").getContext("2d")!;
  probe.font = "24px Galmuri11";
  const widest = Math.max(...lines.map((l) => probe.measureText(l.text).width), probe.measureText(title).width * 1.5);
  const W = Math.max(720, Math.ceil(widest) + LEFT + 48);
  const gaps = lines.filter((l) => l.gap).length;
  const H = 152 + (lines.length + gaps) * LH + 128;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fbf3e0";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#e6d6b4";
  for (let y = 112 + LH; y < H - 96; y += LH) ctx.fillRect(24, y, W - 48, 2);
  ctx.fillStyle = "#e8b4a8";
  ctx.fillRect(LEFT - 20, 0, 3, H);
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#3a2b2f";
  ctx.font = "36px Galmuri11";
  ctx.fillText(title, LEFT, 72);
  ctx.font = "24px Galmuri11";
  ctx.fillStyle = "#8a6a5a";
  ctx.fillText(author, LEFT, 108);
  ctx.fillStyle = "#3a2b2f";
  let y = 112 + LH;
  for (const l of lines) {
    if (l.gap) y += LH;
    ctx.fillText(l.text, LEFT, y + LH - 10);
    y += LH;
  }
  ctx.fillStyle = "#8a6a5a";
  ctx.fillText(`${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 · 휴앤서관에서 옮겨 적음`, LEFT, H - 56);
  ctx.fillStyle = "#b9a582";
  ctx.fillText(location.host, LEFT, H - 22);
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("노트를 만들지 못했어요"))), "image/png"));
}
