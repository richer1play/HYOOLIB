// 책장 넘기기 화면의 펼친 책 (128x80 픽셀). 장마다 글줄 모양이 달라서 넘길 때마다 새 장처럼 보인다.

import { Px, rng } from "./px";

export const BOOK_W = 128;
export const BOOK_H = 80;

const INK = "#3a2b2f";
const COVER = "#7a3b30";
const COVER_D = "#5a2a24";
const PAGE = "#fbf3e0";
const PAGE_D = "#eadcbf";
const PAGE_DD = "#d2bf9b";
const TEXT = "#b9a582";
const TITLE = "#8a6a5a";
const RIBBON = "#b4544a";

const LX = 8; // 왼쪽 페이지 x
const PY = 6;
const PW = 56;
const PH = 64;
const GX = LX + PW; // 책등

/** 한 쪽. seed = 쪽 번호, w = 보이는 폭(넘기는 중엔 좁아짐), lift = 들린 높이 */
function page(p: Px, x: number, w: number, seed: number, side: "l" | "r", lift = 0) {
  if (w < 1) return;
  const y = PY - lift;
  p.rect(x, y, w, PH, PAGE);
  if (w > 6) {
    // 책등 쪽 그늘
    p.rect(side === "l" ? x + w - 4 : x, y, 4, PH, PAGE_D);
    p.vline(side === "l" ? x + w - 1 : x, y, PH, PAGE_DD);
  }
  if (lift > 0) {
    // 들린 쪽은 테두리로 구분
    p.hline(x, y, w, PAGE_DD);
    p.vline(side === "l" ? x : x + w - 1, y, PH, PAGE_DD);
  }
  const s = w / PW;
  const r = rng(seed * 7919 + 13);
  let ly = y + 7;
  if (seed % 6 === 0) {
    // 장 첫머리: 제목 자리
    p.hline(x + Math.round(18 * s), ly + 2, Math.max(1, Math.round(20 * s)), TITLE);
    ly += 10;
  }
  while (ly < y + PH - 8) {
    const indent = r() < 0.2 ? 4 : 0;
    const short = r() < 0.14;
    const len = short ? 10 + Math.floor(r() * 24) : PW - 15 - indent;
    p.hline(x + Math.round((7 + indent) * s), ly, Math.max(1, Math.round(len * s)), TEXT);
    ly += short ? 7 : 4;
  }
  // 쪽 번호 자리
  p.hline(x + Math.round((side === "l" ? 8 : PW - 11) * s), y + PH - 4, Math.max(1, Math.round(3 * s)), TEXT);
}

/** leaf = 지금까지 넘긴 장 수, t = 넘기는 중이면 0~1 */
export function drawBook(p: Px, leaf: number, t: number | null) {
  p.ctx.clearRect(0, 0, BOOK_W, BOOK_H);
  p.ellipse(64, 75, 60, 3, "rgba(0,0,0,0.3)");
  // 표지
  p.rect(3, 3, 122, 72, INK);
  p.rect(4, 4, 120, 70, COVER);
  p.hline(4, 73, 120, COVER_D);
  // 쌓인 종이 가장자리
  p.rect(6, 6, 116, 67, PAGE_DD);
  p.hline(7, 71, 114, PAGE_D);
  p.hline(7, 72, 114, PAGE_DD);

  const L = leaf * 2;
  page(p, LX, PW, L, "l");
  page(p, GX, PW, t === null ? L + 1 : L + 3, "r");
  if (t !== null) {
    const w = Math.round(PW * Math.abs(Math.cos(Math.PI * t)));
    const lift = Math.round(Math.sin(Math.PI * t) * 4);
    if (t < 0.5) {
      p.dither(GX + w, PY, Math.min(6, PW - w), PH, PAGE_D, PAGE_DD, 0.5); // 넘어가는 쪽 그림자
      page(p, GX, w, L + 1, "r", lift);
    } else {
      p.dither(GX - w - 6 < LX ? LX : GX - w - 6, PY, Math.min(6, PW - w), PH, PAGE_D, PAGE_DD, 0.5);
      page(p, GX - w, w, L + 2, "l", lift);
    }
  }
  // 책갈피 끈
  p.rect(94, 70, 3, 8, RIBBON);
  p.px(94, 78, RIBBON);
  p.px(96, 78, RIBBON);
}
