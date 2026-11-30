// 함께 읽는 시간: 산사의 공동 예불처럼, 하루 두 번 같은 시각에 모두 같은 시 한 편을 읽는다.
// 시각과 날짜는 기기 기준 (한국에서 쓰면 모두 같은 시·같은 시각).
// 시험용: 주소에 ?together=1 이면 지금이 함께 읽는 시간인 것처럼.

import { CATALOG, type Book } from "../shared/catalog";

export const TOGETHER_HOURS = [8, 22]; // 아침 8시, 밤 10시
export const TOGETHER_MINUTES = 10;

const forced = new URLSearchParams(location.search).get("together") === "1";

export function togetherActive(d = new Date()): boolean {
  return forced || (TOGETHER_HOURS.includes(d.getHours()) && d.getMinutes() < TOGETHER_MINUTES);
}

/** 오늘의 시: 날마다 서가의 시를 차례로 한 편씩 */
export function poemOfDay(d = new Date()): Book {
  const poems = CATALOG.filter((b) => b.kind === "poem");
  const day = Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / 86_400_000);
  return poems[day % poems.length];
}

/** "아침 8시 · 밤 10시" */
export function togetherHoursText(): string {
  return TOGETHER_HOURS.map((h) => (h < 12 ? `아침 ${h}시` : `밤 ${h - 12}시`)).join(" · ");
}
