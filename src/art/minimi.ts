// 미니미 캐릭터. 16x20 픽셀, 머리가 큰 2.5등신.
//
// 글자 → 색 (palette 는 variant 마다 바뀜)
//   o 외곽선   s 피부   S 피부 그림자   b 볼터치   m 입   e 눈   w 눈 하이라이트
//   h 머리     H 머리 그림자   L 머리 하이라이트
//   c 옷       C 옷 그림자     k 옷깃
//   p 바지     f 신발
//   t 모자     T 모자 그림자   q 방울
//   n 책장(종이)  N 종이 그림자  B 책 표지

import { sym, sprite, bake, type Palette, type Sprite } from "./pixel";
import { C } from "./palette";

export type HairStyle = "bob" | "buns" | "beanie" | "short" | "long" | "band";
export type Pose = "front" | "back" | "side" | "sit" | "sitBack";

// ── 머리 윗부분 (0~7줄) ─────────────────────────────

const TOP: Record<HairStyle, string[]> = {
  bob: [
    sym("........"),
    sym(".....ooo"),
    sym("...oohhh"),
    "..ohhLLhhhhhho..",
    ".ohhLhhhhhhhhho.",
    sym(".ohhhhhh"),
    sym("ohhhhhhh"),
    sym("ohHhhhhh"),
  ],
  buns: [
    sym(".ooo...."),
    sym("ohLhoooo"),
    sym("ohhhohhh"),
    sym(".ooohhhh"),
    ".ohhLhhhhhhhhho.",
    sym(".ohhhhhh"),
    sym("ohhhhhhh"),
    sym("ohHhhhhh"),
  ],
  short: [] as string[], // 아래에서 단발 모양을 빌려 씀 (예전 16px 그림은 시안 보드에만)
  long: [] as string[],
  band: [] as string[],
  beanie: [
    sym("......oo"),
    sym(".....oqq"),
    sym("...ooooq"),
    sym("..ottttt"),
    sym(".otttttt"),
    sym(".otTttTt"),
    sym("oTTTTTTT"),
    sym("oTtTtTtT"),
  ],
};

// 새 머리 모양(짧은·긴·머리띠)은 예전 16px 그림(시안 보드용)에서 단발 윗부분을 빌려 쓴다. 방 안·열람증은 HD(art/hd/chars.ts)
TOP.short = TOP.bob;
TOP.long = TOP.bob;
TOP.band = TOP.bob;

// ── 얼굴 (8~12줄) ───────────────────────────────────

const FACE = [
  sym("ohhsshhs"), // 앞머리 끝
  sym("ohssssss"),
  "ohsswesssswessho", // 눈 윗줄 (하이라이트는 양쪽 다 왼쪽)
  sym("ohsseess"),
  sym("ohsbsssm"), // 볼터치 + 입
];

// 책을 내려다보는 얼굴 (눈을 한 줄로 → 아래를 보는 느낌)
const FACE_DOWN = [
  sym("ohhsshhs"),
  sym("ohssssss"),
  sym("ohssssss"),
  sym("ohsseess"),
  sym("ohsbssss"),
];

const BACK_HEAD = [
  sym("ohhhhhhh"),
  sym("ohhhhhhh"),
  sym("ohHhhhhh"),
  sym("ohHhhhhh"),
  sym("ohhHhhhh"),
];

// ── 턱 + 몸 (13~19줄) ───────────────────────────────

/** 단발은 머리카락이 턱 옆까지 내려온다 */
const CHIN_FRONT: Record<HairStyle, string[]> = {
  bob: [sym("ohhsssss"), sym(".ohooooo"), sym("..oocckk")],
  buns: [sym(".oosssss"), sym("..oooooo"), sym("...occkk")],
  beanie: [sym(".oosssss"), sym("..oooooo"), sym("...occkk")],
  short: [sym(".oosssss"), sym("..oooooo"), sym("...occkk")],
  long: [sym("ohhsssss"), sym(".ohooooo"), sym("..oocckk")],
  band: [sym(".oosssss"), sym("..oooooo"), sym("...occkk")],
};

const CHIN_BACK: Record<HairStyle, string[]> = {
  bob: [sym("ohhhhhhh"), sym(".ohHHHHH"), sym("..oocccc")],
  buns: [sym(".ohhhhhh"), sym("..oHHHHH"), sym("...occcc")],
  beanie: [sym(".ohhhhhh"), sym("..oHHHHH"), sym("...occcc")],
  short: [sym(".ohhhhhh"), sym("..oHHHHH"), sym("...occcc")],
  long: [sym("ohhhhhhh"), sym(".ohHHHHH"), sym("..oocccc")],
  band: [sym(".ohhhhhh"), sym("..oHHHHH"), sym("...occcc")],
};

const TORSO = [
  sym("..oCcccc"),
  sym("..osCccc"), // 손
];

/** 다리 2줄 × 걸음 프레임 3개 (0 = 서 있기, 1·2 = 한 발씩 들기) */
const LEGS_FRONT: string[][] = [
  [sym("...opppp"), sym("...offo.")],
  ["...opppppoffo...", "...offo........."],
  ["...offopppppo...", ".........offo..."],
];

// 앉은 모습: 책상이 허리 아래를 가리므로 16줄까지만
const BODY_SIT = [sym("..oCcccc")];

// ── 옆모습 (오른쪽을 봄, 왼쪽은 좌우 반전) ─────────────

const SIDE_FACE = [
  "ohhhhhhhh" + "shhsss" + "o",
  "ohhhhhhh" + "sssssss" + "o",
  "ohhhhhhh" + "ssss" + "we" + "s" + "o",
  "ohhhhhhh" + "ssss" + "ee" + "s" + "o",
  "ohhhhhhh" + "sssbssm" + "o",
];

const SIDE_CHIN: Record<HairStyle, string[]> = {
  bob: ["ohhhhhhh" + "ssssss" + "o.", ".ohhHHHH" + "oooooo" + ".."],
  buns: [".ohhhhhh" + "ssssss" + "o.", "..oHHHHH" + "oooooo" + ".."],
  beanie: [".ohhhhhh" + "ssssss" + "o.", "..oHHHHH" + "oooooo" + ".."],
  short: [".ohhhhhh" + "ssssss" + "o.", "..oHHHHH" + "oooooo" + ".."],
  long: ["ohhhhhhh" + "ssssss" + "o.", ".ohhHHHH" + "oooooo" + ".."],
  band: [".ohhhhhh" + "ssssss" + "o.", "..oHHHHH" + "oooooo" + ".."],
};

const SIDE_TORSO = [
  "....occcckko....",
  "....oCcccccco...",
  "....oCccscco....",
];

const LEGS_SIDE: string[][] = [
  ["....opppppo.....", "....offoffo....."],
  ["...oppo.oppo....", "..offo...offo..."],
  ["....opppppo.....", "....offoffo....."],
];

export type Frame = 0 | 1 | 2;

function build(style: HairStyle, pose: Pose, frame: Frame): Sprite {
  const name = `${style}-${pose}-${frame}`;
  switch (pose) {
    case "front":
      return sprite(name, [...TOP[style], ...FACE, ...CHIN_FRONT[style], ...TORSO, ...LEGS_FRONT[frame]]);
    case "back":
      return sprite(name, [...TOP[style], ...BACK_HEAD, ...CHIN_BACK[style], ...TORSO, ...LEGS_FRONT[frame]]);
    case "side":
      return sprite(name, [...TOP[style], ...SIDE_FACE, ...SIDE_CHIN[style], ...SIDE_TORSO, ...LEGS_SIDE[frame]]);
    case "sit":
      return sprite(name, [...TOP[style], ...FACE_DOWN, ...CHIN_FRONT[style], ...BODY_SIT]);
    case "sitBack":
      return sprite(name, [...TOP[style], ...BACK_HEAD, ...CHIN_BACK[style], ...BODY_SIT]);
  }
}

// ── 책상 위에 펼친 책 (손 포함) ─────────────────────

export const OPEN_BOOK = sprite("open-book", [
  ".oooo..oooo.",
  "onnnnoonnnno",
  "snNNnoonNNns",
  "onnnnoonnnno",
  ".oooooooooo.",
]);

// ── 캐릭터 종류 ─────────────────────────────────────

export interface Variant {
  id: string;
  style: HairStyle;
  /** 자동 별명 예시 */
  nickname: string;
  hair: [base: string, shade: string, light: string];
  cloth: [base: string, shade: string];
  collar: string;
  hat?: [base: string, shade: string];
  pompom?: string;
  bookCover: string;
}

export const VARIANTS: Variant[] = [
  {
    id: "bookmark",
    style: "bob",
    nickname: "조용한 책갈피",
    hair: ["#7a4b33", "#5c3524", "#a06a45"],
    cloth: ["#f1e2c4", "#d6bf98"],
    collar: "#c9736b",
    bookCover: "#b4544a",
  },
  {
    id: "pencil",
    style: "buns",
    nickname: "포근한 연필",
    hair: ["#3d3a55", "#2a2840", "#5f5b80"],
    cloth: ["#6f9c78", "#557d5e"],
    collar: "#fffaf0",
    bookCover: "#4a6a9c",
  },
  {
    id: "owl",
    style: "beanie",
    nickname: "졸린 부엉이",
    hair: ["#d9a35b", "#b47f3e", "#f0c27a"],
    cloth: ["#4f5f94", "#3c4975"],
    collar: "#fffaf0",
    hat: ["#e0b54a", "#bf9437"],
    pompom: "#fff4dc",
    bookCover: "#5e8c6a",
  },
  {
    id: "bookworm",
    style: "bob",
    nickname: "작은 책벌레",
    hair: ["#a99bd6", "#8577b8", "#c9bfea"],
    cloth: ["#e7a6a6", "#c98585"],
    collar: "#fffaf0",
    bookCover: "#d9a94a",
  },
];

export function paletteOf(v: Variant): Palette {
  return {
    o: C.outline,
    s: C.skin,
    S: C.skinShade,
    b: C.blush,
    m: C.mouth,
    e: C.eye,
    w: C.white,
    h: v.hair[0],
    H: v.hair[1],
    L: v.hair[2],
    c: v.cloth[0],
    C: v.cloth[1],
    k: v.collar,
    p: C.pants,
    f: C.shoes,
    t: v.hat?.[0] ?? v.hair[0],
    T: v.hat?.[1] ?? v.hair[1],
    q: v.pompom ?? C.white,
    n: C.page,
    N: C.pageShade,
    B: v.bookCover,
  };
}

/** variant + 자세 + 걸음 프레임 → 구워진 캔버스 (한 번 구우면 캐시) */
const cache = new Map<string, HTMLCanvasElement>();
export function minimi(v: Variant, pose: Pose, flip = false, frame: Frame = 0): HTMLCanvasElement {
  const key = `${v.id}:${pose}:${flip}:${frame}`;
  let c = cache.get(key);
  if (!c) {
    c = bake(build(v.style, pose, frame), paletteOf(v), flip);
    cache.set(key, c);
  }
  return c;
}

const bookCache = new Map<string, HTMLCanvasElement>();
export function openBook(v: Variant): HTMLCanvasElement {
  let c = bookCache.get(v.id);
  if (!c) {
    c = bake(OPEN_BOOK, paletteOf(v));
    bookCache.set(v.id, c);
  }
  return c;
}

// ── 꾸미기: 머리 모양 × 머리색 × 옷색 ────────────────

export const STYLES: { id: HairStyle; label: string }[] = [
  { id: "bob", label: "단발" },
  { id: "buns", label: "똥머리" },
  { id: "beanie", label: "비니" },
  { id: "short", label: "짧은 머리" },
  { id: "long", label: "긴 머리" },
  { id: "band", label: "머리띠" },
];

export const HAIR_COLORS: { label: string; c: [string, string, string] }[] = [
  { label: "밤색", c: ["#7a4b33", "#5c3524", "#a06a45"] },
  { label: "먹색", c: ["#3d3a55", "#2a2840", "#5f5b80"] },
  { label: "꿀색", c: ["#d9a35b", "#b47f3e", "#f0c27a"] },
  { label: "라벤더", c: ["#a99bd6", "#8577b8", "#c9bfea"] },
  { label: "벚꽃", c: ["#e8a3b0", "#c98090", "#f6c6cf"] },
  { label: "와인", c: ["#8e3a4a", "#6c2a38", "#b45a6a"] },
  { label: "잿빛", c: ["#8c8c9c", "#6c6c7c", "#b4b4c4"] },
  { label: "민트", c: ["#6fb0a0", "#4f8c7e", "#9cd4c4"] },
];

export const CLOTH_COLORS: { label: string; c: [string, string]; hat: [string, string]; book: string; need?: number }[] = [
  { label: "크림", c: ["#f1e2c4", "#d6bf98"], hat: ["#b4544a", "#8e3e36"], book: "#b4544a" },
  { label: "숲", c: ["#6f9c78", "#557d5e"], hat: ["#e0b54a", "#bf9437"], book: "#4a6a9c" },
  { label: "밤하늘", c: ["#4f5f94", "#3c4975"], hat: ["#e0b54a", "#bf9437"], book: "#5e8c6a" },
  { label: "딸기우유", c: ["#e7a6a6", "#c98585"], hat: ["#fff4dc", "#e6d6b8"], book: "#d9a94a" },
  { label: "포도", c: ["#8a5a8c", "#6c446e"], hat: ["#7fae6a", "#5e8c4a"], book: "#e6dcc8" },
  { label: "겨자", c: ["#d9a94a", "#b88a35"], hat: ["#4f5f94", "#3c4975"], book: "#8a5a8c" },
  // 열람 도장을 모으면 열리는 옷 (need = 도장 수)
  { label: "단풍", c: ["#c8643a", "#a44e2c"], hat: ["#f0c27a", "#c99a50"], book: "#3f6e52", need: 3 },
  { label: "별밤", c: ["#2e3a6a", "#222b50"], hat: ["#ffd98c", "#d9b060"], book: "#c99a3c", need: 7 },
  { label: "사서 조끼", c: ["#5e3c2c", "#47291d"], hat: ["#e8dcc0", "#c8b890"], book: "#b4544a", need: 14 },
  // 2026-12-02 추가 (번호가 바뀌지 않게 뒤에 붙임: 이미 고른 사람의 옷이 달라지지 않도록)
  { label: "하늘", c: ["#8fb8de", "#6f98be"], hat: ["#4f5f94", "#3c4975"], book: "#b4544a" },
  { label: "코코아", c: ["#8a6450", "#6e4e3e"], hat: ["#e7a6a6", "#c98585"], book: "#5e8c6a" },
  { label: "올리브", c: ["#8a9a5a", "#6e7c46"], hat: ["#d9a94a", "#b88a35"], book: "#4f5f94" },
];

export interface Look {
  style: number;
  hair: number;
  cloth: number;
}

export function lookToVariant(l: Look, nickname = ""): Variant {
  const style = STYLES[l.style % STYLES.length].id;
  const hair = HAIR_COLORS[l.hair % HAIR_COLORS.length];
  const cloth = CLOTH_COLORS[l.cloth % CLOTH_COLORS.length];
  return {
    id: `look-${l.style}-${l.hair}-${l.cloth}`,
    style,
    nickname,
    hair: hair.c,
    cloth: cloth.c,
    collar: l.cloth % CLOTH_COLORS.length === 0 ? "#c9736b" : "#fffaf0",
    hat: cloth.hat,
    pompom: "#fff4dc",
    bookCover: cloth.book,
  };
}
