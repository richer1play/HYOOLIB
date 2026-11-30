// 길찾기: 4px 격자 위 너비 우선 탐색(BFS) + 직선으로 갈 수 있는 구간은 건너뛰기.
// 방이 작아서(80x48칸) 매번 새로 찾아도 충분히 빠르다.

import { ROOM_W, ROOM_H, isWalkable } from "./world";

const CELL = 4;
const COLS = Math.ceil(ROOM_W / CELL);
const ROWS = Math.ceil(ROOM_H / CELL);

const walk: boolean[] = [];
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) walk.push(isWalkable(c * CELL + CELL / 2, r * CELL + CELL / 2));
}

const idx = (c: number, r: number) => r * COLS + c;
const cellOf = (x: number, y: number) => ({
  c: Math.max(0, Math.min(COLS - 1, Math.floor(x / CELL))),
  r: Math.max(0, Math.min(ROWS - 1, Math.floor(y / CELL))),
});
const center = (c: number, r: number) => ({ x: c * CELL + CELL / 2, y: r * CELL + CELL / 2 });

const DIRS = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];

/** 막힌 곳을 눌렀으면 가장 가까운 갈 수 있는 칸으로 */
function nearestOpen(c: number, r: number): { c: number; r: number } | null {
  if (walk[idx(c, r)]) return { c, r };
  for (let d = 1; d < Math.max(COLS, ROWS); d++) {
    let best: { c: number; r: number; dist: number } | null = null;
    for (let dr = -d; dr <= d; dr++) {
      for (let dc = -d; dc <= d; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== d) continue;
        const nc = c + dc;
        const nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS || !walk[idx(nc, nr)]) continue;
        const dist = dc * dc + dr * dr;
        if (!best || dist < best.dist) best = { c: nc, r: nr, dist };
      }
    }
    if (best) return best;
  }
  return null;
}

function lineClear(a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!isWalkable(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
  }
  return true;
}

export interface Point {
  x: number;
  y: number;
}

/** from → to 경로 (from 은 빼고, 도착점 포함). 못 가면 빈 배열 */
export function findPath(from: Point, to: Point): Point[] {
  const s = cellOf(from.x, from.y);
  const start = nearestOpen(s.c, s.r);
  const t = cellOf(to.x, to.y);
  const goal = nearestOpen(t.c, t.r);
  if (!start || !goal) return [];

  const prev = new Int32Array(COLS * ROWS).fill(-1);
  const startI = idx(start.c, start.r);
  const goalI = idx(goal.c, goal.r);
  prev[startI] = startI;
  const queue = [startI];
  for (let q = 0; q < queue.length && prev[goalI] === -1; q++) {
    const cur = queue[q];
    const c = cur % COLS;
    const r = Math.floor(cur / COLS);
    for (const [dc, dr] of DIRS) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
      const ni = idx(nc, nr);
      if (prev[ni] !== -1 || !walk[ni]) continue;
      // 대각선은 양옆이 다 열려 있을 때만 (모서리 끼임 방지)
      if (dc && dr && (!walk[idx(c + dc, r)] || !walk[idx(c, r + dr)])) continue;
      prev[ni] = cur;
      queue.push(ni);
    }
  }
  if (prev[goalI] === -1) return [];

  const cells: Point[] = [];
  for (let cur = goalI; cur !== startI; cur = prev[cur]) cells.push(center(cur % COLS, Math.floor(cur / COLS)));
  cells.reverse();
  // 마지막 점은 막히지 않았다면 누른 위치 그대로
  if (cells.length && isWalkable(to.x, to.y)) cells[cells.length - 1] = { x: to.x, y: to.y };

  // 직선으로 갈 수 있으면 중간 점 생략
  const out: Point[] = [];
  let anchor: Point = from;
  for (let i = 0; i < cells.length; i++) {
    const next = cells[i + 1];
    if (next && lineClear(anchor, next)) continue;
    out.push(cells[i]);
    anchor = cells[i];
  }
  return out;
}
