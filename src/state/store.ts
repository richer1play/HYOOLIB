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

/** 오늘 휴앤서관에 머문 시간(초) */
export function loadTodaySeconds(): number {
  const t = read<{ date: string; seconds: number }>(KEY_TODAY);
  return t && t.date === todayKey() ? t.seconds : 0;
}

export function saveTodaySeconds(seconds: number) {
  write(KEY_TODAY, { date: todayKey(), seconds: Math.floor(seconds) });
  const days = loadDays();
  days[dayKey()] = Math.max(days[dayKey()] ?? 0, Math.floor(seconds));
  // 400일 넘은 기록은 지움
  const keys = Object.keys(days).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - 400))) delete days[k];
  write(KEY_DAYS, days);
}

// ── 날마다 머문 시간 (도장판) ──
const KEY_DAYS = "hyu.days.v1";
/** 하루에 이만큼(초) 머물면 도장 하나 */
export const STAMP_SECONDS = 10 * 60;

/** 2026-12-01 (기기 날짜) */
export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const loadDays = (): Record<string, number> => read<Record<string, number>>(KEY_DAYS) ?? {};

export interface Record_ {
  days: Record<string, number>;
  stamps: number; // 지금까지 받은 도장
  streak: number; // 연속으로 도장 받은 날 (오늘 아직이면 어제까지)
  week: number; // 이번 주(월~일) 머문 초
  total: number;
}

export function readingRecord(todaySeconds: number, now = new Date()): Record_ {
  const days = loadDays();
  days[dayKey(now)] = Math.max(days[dayKey(now)] ?? 0, Math.floor(todaySeconds));
  const stamped = (d: Date) => (days[dayKey(d)] ?? 0) >= STAMP_SECONDS;
  const stamps = Object.values(days).filter((s) => s >= STAMP_SECONDS).length;
  const d = new Date(now);
  if (!stamped(d)) d.setDate(d.getDate() - 1);
  let streak = 0;
  while (stamped(d)) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  let week = 0;
  for (let i = 0; i < 7; i++) {
    const x = new Date(monday);
    x.setDate(monday.getDate() + i);
    week += days[dayKey(x)] ?? 0;
  }
  const total = Object.values(days).reduce((a, b) => a + b, 0);
  return { days, stamps, streak, week, total };
}
