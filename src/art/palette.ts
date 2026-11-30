// 휴도서관 공용 색상표. 새 색이 필요하면 여기에 먼저 추가한다.
// 톤: 따뜻한 나무색 + 크림 벽 + 밤하늘 남색 + 스탠드의 노란 불빛.

export const C = {
  outline: "#3a2b2f",

  // 피부
  skin: "#fbd8c0",
  skinShade: "#eab79c",
  blush: "#f4a3a0",
  mouth: "#c9736b",
  eye: "#3a2b2f",
  white: "#ffffff",

  // 옷 공통
  pants: "#4a4058",
  shoes: "#6b4a3a",

  // 책
  page: "#fffaf0",
  pageShade: "#e6dcc8",

  // 방
  wall: "#ead8b6",
  wallShade: "#dcc59f",
  beam: "#5e3c28",
  beamLight: "#7d5238",
  woodDark: "#4f3020",
  wood: "#6e4630",
  woodMid: "#8a5a3a",
  woodLight: "#a8744f",
  woodHighlight: "#c48e62",
  shelfBack: "#3a2620",
  floorA: "#c4925f",
  floorB: "#bb8856",
  floorLine: "#9e6f42",
  floorLight: "#d4a370",

  skyTop: "#1d2747",
  skyBottom: "#3a4a7a",
  star: "#fff6c8",
  moon: "#fff2b0",

  curtain: "#a8524a",
  curtainShade: "#86403a",

  lampShade: "#3f7a52",
  lampShadeLight: "#5e9c6e",
  brass: "#d9b25a",
  brassDark: "#a8843a",
  glow: "rgba(255, 214, 140, 0.13)",

  rug: "#5e8c6a",
  rugBorder: "#476b51",
  rugPattern: "#d9c19c",

  cushion: "#b4544a",
  plant: "#5e9c6e",
  plantDark: "#3f7a52",
  pot: "#c97a4a",
  potDark: "#a05f36",

  vinyl: "#2a2228",
  vinylLabel: "#d9604a",
} as const;

/** 서가의 책등 색 */
export const BOOK_COLORS = [
  "#b4544a", "#5e8c6a", "#4a6a9c", "#d9a94a", "#e6dcc8",
  "#8a5a8c", "#c97a4a", "#3f5f5a", "#a8423a", "#6f8fb0",
  "#9c7a5a", "#d98a8a",
];
