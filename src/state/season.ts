// 계절 장식. 크리스마스 시즌: 11월 25일 ~ 1월 6일.
// 시험용: 주소에 ?season=christmas 또는 ?season=none

export type Season = "christmas" | null;

export function currentSeason(now = new Date()): Season {
  try {
    const q = new URLSearchParams(location.search).get("season");
    if (q === "christmas") return "christmas";
    if (q === "none") return null;
  } catch {
    /* 주소를 못 읽으면 날짜로 */
  }
  const m = now.getMonth();
  const d = now.getDate();
  if ((m === 10 && d >= 25) || m === 11 || (m === 0 && d <= 6)) return "christmas";
  return null;
}

export const SEASON: Season = currentSeason();
