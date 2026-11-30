// 사진 남기기: 지금 열람실 장면(이름표 없이)을 두 배로 키우고 아래에 한 줄 띠를 붙인다.
// 이름표를 빼는 건 다른 사람의 별명이 사진에 남지 않게 하려는 것.

const BAND = 64;

export function photoCaption(room: number, d = new Date()): string {
  const h = d.getHours();
  const part = h < 5 ? "새벽" : h < 11 ? "아침" : h < 17 ? "낮" : h < 20 ? "저녁" : "밤";
  return `휴앤서관 · 제${room}열람실 · ${d.getMonth() + 1}월 ${d.getDate()}일 ${part}`;
}

export function makePhoto(art: HTMLCanvasElement, caption: string): Promise<Blob> {
  const W = art.width * 2;
  const H = art.height * 2;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H + BAND;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#141a30";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(art, 0, 0, W, H);
  ctx.font = "24px Galmuri11";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffd98c";
  ctx.fillText(caption, 24, H + BAND / 2);
  ctx.textAlign = "right";
  ctx.fillStyle = "#aab3cf";
  ctx.fillText(location.host, W - 24, H + BAND / 2);
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("사진을 만들지 못했어요"))), "image/png"));
}

export function photoFileName(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `hyoolib-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.png`;
}
