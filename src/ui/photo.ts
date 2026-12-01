// 사진 남기기: 지금 열람실 장면(이름표 없이)을 두 배로 키우고 아래에 두 줄 띠(장소, 찍은 날짜·시각)를 붙인다.
// 이름표를 빼는 건 다른 사람의 별명이 사진에 남지 않게 하려는 것.
// 같은 파일에 필사 노트, 나의 열람 기록 카드도 있다. 세 그림 모두 링크(주소)는 넣지 않는다.

import { A } from "../art/hd/px";
import { ZONES } from "../shared/layout";
import { stampSprite, dayNumber, STAMP_INK } from "../art/stamps";

const BAND = 88; // 아래 띠: 장소 한 줄 + 날짜·시각 한 줄

/** 2026년 12월 1일 22:05 */
export function stamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function photoCaption(room: number, place: string): string {
  return `휴앤서관 ${room}관 ${place}`;
}

/** zone: 지금 있는 방만 잘라서 찍는다 */
export function makePhoto(art: HTMLCanvasElement, caption: string, zone: "reading" | "lounge" = "reading", d = new Date()): Promise<Blob> {
  const sx = A(ZONES[zone].x0);
  const sw = A(ZONES[zone].x1) - sx;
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
  ctx.fillText(stamp(d), 24, H + 62);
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
  ctx.fillText("휴앤서관에서 옮겨 적음", LEFT, H - 56);
  ctx.fillStyle = "#b9a582";
  ctx.fillText(stamp(d), LEFT, H - 22);
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("노트를 만들지 못했어요"))), "image/png"));
}

export interface RecordCard {
  nickname: string;
  today: number; // 오늘 머문 초
  week: number;
  total: number;
  stamps: number;
  streak: number;
  days: Record<string, number>; // 날짜(2026-12-01) → 머문 초
  stampSeconds: number;
  dayKey: (d: Date) => string;
}

/** 나의 열람 기록 카드: 열람증 모양 종이에 이번 달 도장판과 숫자 */
export function makeRecordCard(r: RecordCard, d = new Date()): Promise<Blob> {
  const W = 720;
  const CELL = 88;
  const GX = (W - CELL * 7) / 2;
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const weeks = Math.ceil((first.getDay() + last) / 7);
  const GY = 300;
  const H = GY + 40 + weeks * CELL + 96;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  // 종이 + 나무 띠 (열람증)
  ctx.fillStyle = "#f6ecd6";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#4f3020";
  ctx.fillRect(0, 0, W, 72);
  ctx.textBaseline = "middle";
  ctx.font = "36px Galmuri11";
  ctx.fillStyle = "#f6ecd6";
  ctx.fillText("나의 열람 기록", 32, 38);
  ctx.font = "24px Galmuri11";
  ctx.textAlign = "right";
  ctx.fillStyle = "#ffd98c";
  ctx.fillText("휴앤서관 열람증", W - 32, 38);
  ctx.textAlign = "left";
  ctx.fillStyle = "#8a6a5a";
  ctx.fillText(r.nickname, 32, 108);
  // 숫자 넷
  const min = (s: number) => {
    const m = Math.floor(s / 60);
    return m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간 ${m % 60}분`;
  };
  const nums: [string, string][] = [
    [min(r.today), "오늘"],
    [min(r.week), "이번 주"],
    [`${r.stamps}개`, "도장"],
    [`${r.streak}일`, "연속"],
  ];
  const bw = (W - 64 - 3 * 12) / 4;
  nums.forEach(([big, small], i) => {
    const x = 32 + i * (bw + 12);
    ctx.fillStyle = "#e9dcbf";
    ctx.fillRect(x, 140, bw, 104);
    ctx.textAlign = "center";
    ctx.fillStyle = "#b4544a";
    ctx.font = "24px Galmuri11";
    ctx.fillText(big, x + bw / 2, 178);
    ctx.fillStyle = "#8a6a5a";
    ctx.fillText(small, x + bw / 2, 218);
  });
  // 도장판
  ctx.textAlign = "left";
  ctx.fillStyle = "#3a2b2f";
  ctx.fillText(`${d.getMonth() + 1}월 도장판`, 32, 276);
  ctx.textAlign = "center";
  ["일", "월", "화", "수", "목", "금", "토"].forEach((w, i) => {
    ctx.fillStyle = i === 0 ? "#b4544a" : "#8a6a5a";
    ctx.fillText(w, GX + i * CELL + CELL / 2, GY + 18);
  });
  for (let day = 1; day <= last; day++) {
    const k = first.getDay() + day - 1;
    const x = GX + (k % 7) * CELL;
    const y = GY + 40 + Math.floor(k / 7) * CELL;
    const date = new Date(d.getFullYear(), d.getMonth(), day);
    const on = (r.days[r.dayKey(date)] ?? 0) >= r.stampSeconds;
    ctx.fillStyle = on ? "#fbf3e0" : "#e9dcbf";
    ctx.fillRect(x + 3, y + 3, CELL - 6, CELL - 6);
    if (day === d.getDate()) {
      ctx.strokeStyle = "#d9a94a";
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 4.5, y + 4.5, CELL - 9, CELL - 9);
    }
    ctx.fillStyle = on ? "rgba(138,106,90,0.7)" : day > d.getDate() ? "#cbb999" : "#8a6a5a";
    ctx.textAlign = "left";
    ctx.fillText(String(day), x + 10, y + 22);
    if (on) ctx.drawImage(stampSprite(dayNumber(date)), x + 17, y + 22, 55, 55);
  }
  ctx.textAlign = "left";
  ctx.fillStyle = "#8a6a5a";
  ctx.fillText("하루 10분 머물면 도장 하나", 32, H - 56);
  ctx.fillStyle = STAMP_INK;
  ctx.textAlign = "right";
  ctx.fillText(stamp(d), W - 32, H - 56);
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("기록 카드를 만들지 못했어요"))), "image/png"));
}
