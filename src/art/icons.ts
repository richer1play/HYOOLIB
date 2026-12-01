// 머리 위에 뜨는 상태 아이콘 (9x7) 과 말풍선.

import { sprite, bake, Painter, type Sprite } from "./pixel";
import { C } from "./palette";

export type Status = "reading" | "studying" | "music" | "tea" | "writing";
export type Emote = Status | "heart" | "wave";

const ICONS: Record<Emote, Sprite> = {
  wave: sprite("icon-wave", [
    ".o.o.o...",
    "osososo.o",
    "osososoos",
    "ossssssso",
    "osssssso.",
    ".oSsSso..",
    "..oooo...",
  ]),
  heart: sprite("icon-heart", [
    ".oo...oo.",
    "oPPo.oPPo",
    "oPwPoPPPo",
    "oPPPPPPPo",
    ".oPPPPPo.",
    "..oPPPo..",
    "...ooo...",
  ]),
  reading: sprite("icon-reading", [
    ".ooo.ooo.",
    "onnnonnno",
    "onNnonNno",
    "onnnonnno",
    "onNnonNno",
    "ooooooooo",
    ".........",
  ]),
  studying: sprite("icon-studying", [
    "......oo.",
    ".....oPPo",
    "....oyyo.",
    "...oyyo..",
    "..oyyo...",
    ".okko....",
    ".oo......",
  ]),
  music: sprite("icon-music", [
    "...oooooo",
    "...oRRRRo",
    "...o....o",
    "...o....o",
    ".ooo..ooo",
    "oRRo.oRRo",
    ".oo...oo.",
  ]),
  writing: sprite("icon-writing", [
    "......oo.",
    "ooooooPo.",
    "onnnoyyo.",
    "oNNoyyoN.",
    "onnokooo.",
    "oNNNNNNo.",
    "oooooooo.",
  ]),
  tea: sprite("icon-tea", [
    "...q.q...",
    "..q.q....",
    "ooooooo..",
    "oGGGGGooo",
    "occccco.o",
    "ocCcccooo",
    ".ooooo...",
  ]),
};

/** 하단 독 버튼 그림 (9x7) */
export type UiIcon = "photo" | "stamp";
const UI_ICONS: Record<UiIcon, Sprite> = {
  stamp: sprite("icon-stamp", [
    "...ooo...",
    "...oko...",
    "..ooooo..",
    "..okkko..",
    "ooooooooo",
    "oRRRRRRRo",
    "ooooooooo",
  ]),
  photo: sprite("icon-photo", [
    "..ooo....",
    "ooooooooo",
    "oqqqqqqRo",
    "oqqoooqqo",
    "oqqowoqqo",
    "oqqoooqqo",
    "ooooooooo",
  ]),
};

const ICON_PAL = {
  o: C.outline,
  n: C.page,
  N: C.pageShade,
  P: "#f4a3a0",
  y: "#e0b54a",
  s: C.skin,
  S: C.skinShade,
  k: "#e8c49a",
  R: "#d9604a",
  q: "#b8c4d8",
  G: "#7fae6a",
  c: "#fffaf0",
  C: "#e6dcc8",
  w: "#ffffff",
};

const iconCache = new Map<Emote, HTMLCanvasElement>();
export function icon(s: Emote): HTMLCanvasElement {
  let c = iconCache.get(s);
  if (!c) {
    c = bake(ICONS[s], ICON_PAL);
    iconCache.set(s, c);
  }
  return c;
}

const uiCache = new Map<UiIcon, HTMLCanvasElement>();
export function uiIcon(s: UiIcon): HTMLCanvasElement {
  let c = uiCache.get(s);
  if (!c) {
    c = bake(UI_ICONS[s], ICON_PAL);
    uiCache.set(s, c);
  }
  return c;
}

/** 13x11 말풍선 + 아이콘. (tipX, tipY) 는 꼬리 끝 위치 */
export function drawBubble(p: Painter, s: Emote, tipX: number, tipY: number) {
  const w = 13;
  const h = 9;
  const x = tipX - 6;
  const y = tipY - h - 2;
  // 몸통
  p.rect(x + 1, y, w - 2, h, C.outline);
  p.rect(x, y + 1, w, h - 2, C.outline);
  p.rect(x + 1, y + 1, w - 2, h - 2, C.white);
  // 꼬리
  p.rect(tipX - 1, y + h, 3, 1, C.outline);
  p.px(tipX, y + h - 1, C.white);
  p.px(tipX, y + h + 1, C.outline);
  p.blit(icon(s), x + 2, y + 1);
}
