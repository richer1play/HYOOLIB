// 이 브라우저에만 저장하는 작은 기록 (계정 없음).
// 시크릿 창 등에서 저장이 막혀도 서비스는 그대로 돌아가야 하므로 실패는 조용히 넘긴다.

import type { Look } from "../art/minimi";

const KEY_PROFILE = "hyu.profile.v1";
const KEY_TODAY = "hyu.today.v1";

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 저장 불가 — 무시 */
  }
}

export interface Profile {
  look: Look;
  nickname: string;
}

export const loadProfile = () => read<Profile>(KEY_PROFILE);
export const saveProfile = (p: Profile) => write(KEY_PROFILE, p);

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** 오늘 휴도서관에 머문 시간(초) */
export function loadTodaySeconds(): number {
  const t = read<{ date: string; seconds: number }>(KEY_TODAY);
  return t && t.date === todayKey() ? t.seconds : 0;
}

export function saveTodaySeconds(seconds: number) {
  write(KEY_TODAY, { date: todayKey(), seconds: Math.floor(seconds) });
}
