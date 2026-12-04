// 미니맵: 화면 왼쪽 위 작은 지도(두 방, 갈 만한 곳, 나·다른 사람, 지금 보이는 곳) + 누르면 큰 지도.
// 큰 지도는 지금 방 그림을 줄여 보여 주고, 신간 매대·라운지 바 같은 곳의 이름표를 누르면 그곳으로 걸어가 열린다.
// 컴퓨터·휴대폰 같은 자리(화면 왼쪽 위). 위치는 서버로 보내지 않는다: 이미 화면에 있는 것만 그린다.

import { ROOM_W, ROOM_H, FLOOR_Y, WALL_X, WALL_W, DOOR, TABLES, PROPS, LOUNGE, ZONES, zoneAt, type Zone } from "../shared/layout";
import { SPOTS, type Spot } from "../game/world";
import { A, ART_H } from "../art/hd/px";
import type { Avatar } from "../game/avatar";
import type { View } from "../game/view";

type SpotDef = (typeof SPOTS)[number];

/** 큰 지도 이름표 (문은 방마다 반대편 이름) */
function pinLabel(s: SpotDef): string {
  const names: Record<Spot, string> = {
    stand: "신간 매대",
    shelf: "서가",
    window: "창밖",
    music: "라디오",
    cat: "고양이",
    donate: "후원함",
    fire: "벽난로",
    bar: "라운지 바",
    goods: "독서 소품",
    door: "",
  };
  if (s.id === "door") return zoneAt(s.hit.x + s.hit.w / 2) === "reading" ? "라운지로 →" : "← 열람실로";
  return names[s.id];
}
const center = (s: SpotDef) => ({ x: s.hit.x + s.hit.w / 2, y: s.hit.y + s.hit.h / 2 });

/** 작은 지도에 점으로 찍는 곳 (서가·창문·문은 그림 모양으로 알 수 있어 뺌) */
const MINI_DOTS: Spot[] = ["stand", "music", "donate", "fire", "bar", "goods"];

const C = {
  wall: "#3b2a2a",
  floor: "#6e4e36",
  floorL: "#7d5a3e",
  wood: "#40291c",
  part: "#1f1619",
  dot: "#f6ecd6",
  me: "#ffd98c",
  peer: "#aab3cf",
  edge: "#141a30",
  view: "rgba(246,236,214,0.75)",
};

export class MiniMap {
  readonly el: HTMLButtonElement;
  private cv: HTMLCanvasElement;
  private base: HTMLCanvasElement | null = null;
  private W = 120;
  private H = Math.round((120 * ROOM_H) / ROOM_W);
  private dpr = 1;
  private lastKey = "";

  constructor(el: HTMLButtonElement) {
    this.el = el;
    this.cv = document.createElement("canvas");
    this.cv.style.width = `${this.W}px`;
    this.cv.style.height = `${this.H}px`;
    const tag = document.createElement("span");
    tag.textContent = "지도";
    tag.setAttribute("aria-hidden", "true");
    el.append(this.cv, tag);
  }

  /** 방 모양·가구·갈 만한 곳 (바뀌지 않는 부분) */
  private drawBase() {
    const dpr = (this.dpr = Math.max(1, Math.round(window.devicePixelRatio || 1)));
    this.cv.width = this.W * dpr;
    this.cv.height = this.H * dpr;
    const b = document.createElement("canvas");
    b.width = this.cv.width;
    b.height = this.cv.height;
    const g = b.getContext("2d")!;
    const k = (this.W * dpr) / ROOM_W;
    const r = (x: number, y: number, w: number, h: number, c: string) => {
      g.fillStyle = c;
      const x0 = Math.round(x * k);
      const y0 = Math.round(y * k);
      g.fillRect(x0, y0, Math.max(1, Math.round((x + w) * k) - x0), Math.max(1, Math.round((y + h) * k) - y0));
    };
    r(0, 0, ROOM_W, ROOM_H, C.floor);
    r(0, 0, ROOM_W, FLOOR_Y, C.wall);
    for (let y = FLOOR_Y + 12; y < ROOM_H; y += 24) r(0, y, ROOM_W, 3, C.floorL); // 바닥 결
    // 칸막이 (문 자리만 비움)
    r(WALL_X, 0, WALL_W, DOOR.y0, C.part);
    r(WALL_X, DOOR.y1, WALL_W, ROOM_H - DOOR.y1, C.part);
    // 가구
    for (const t of TABLES) r(t.x, t.y, t.w, 18, C.wood);
    r(PROPS.stand.x, PROPS.stand.y, 52, 40, C.wood);
    r(PROPS.music.x, PROPS.music.y, 46, 26, C.wood);
    r(LOUNGE.bar.x, LOUNGE.bar.y, LOUNGE.bar.w, 22, C.wood);
    r(LOUNGE.coffee.x, LOUNGE.coffee.y, LOUNGE.coffee.w, 10, C.wood);
    r(LOUNGE.sofa.x, LOUNGE.sofa.y - 6, LOUNGE.sofa.w, 12, C.wood);
    for (const a of LOUNGE.armchairs) r(a.x - 9, a.y - 6, 18, 12, C.wood);
    r(LOUNGE.goods.x, LOUNGE.goods.y, 34, 28, C.wood);
    r(LOUNGE.fire.x, 40, LOUNGE.fire.w, 32, "#7a3a2a");
    // 갈 만한 곳: 작은 네모
    const d = Math.max(2, Math.round(3 * dpr));
    g.fillStyle = C.dot;
    for (const s of SPOTS) {
      if (!MINI_DOTS.includes(s.id)) continue;
      const c = center(s);
      g.fillRect(Math.round(c.x * k - d / 2), Math.round(Math.min(c.y, ROOM_H - 8) * k - d / 2), d, d);
    }
    this.base = b;
  }

  /** 매 그림마다 부르지만, 바뀐 것이 없으면 그리지 않는다 */
  draw(me: Avatar, peers: Iterable<Avatar>, view: View, now: number) {
    if (this.el.hidden) return;
    const blink = Math.floor(now / 500) % 2;
    const ps = [...peers].filter((p) => p.x >= 0);
    const vw = view.canvas.width / view.scale;
    const vh = view.canvas.height / view.scale;
    const key = [Math.round(me.x), Math.round(me.y), blink, Math.round(view.camX), Math.round(view.camY), Math.round(vw), ...ps.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`)].join("|");
    if (!this.base || (window.devicePixelRatio || 1) !== this.dpr) this.drawBase();
    if (key === this.lastKey) return;
    this.lastKey = key;
    const g = this.cv.getContext("2d")!;
    const dpr = this.dpr;
    const k = (this.W * dpr) / ROOM_W;
    g.drawImage(this.base!, 0, 0);
    // 지금 화면에 보이는 곳
    const { x0, x1 } = view.bounds;
    const vx0 = Math.max(x0, view.camX);
    const vx1 = Math.min(x1, view.camX + vw);
    const vy0 = Math.max(0, view.camY);
    const vy1 = Math.min(ROOM_H, view.camY + vh);
    g.strokeStyle = C.view;
    g.lineWidth = dpr;
    g.strokeRect(Math.round(vx0 * k) + dpr / 2, Math.round(vy0 * k) + dpr / 2, Math.round((vx1 - vx0) * k) - dpr, Math.round((vy1 - vy0) * k) - dpr);
    // 다른 사람
    const pr = Math.max(2, Math.round(2.5 * dpr));
    g.fillStyle = C.peer;
    for (const p of ps) g.fillRect(Math.round(p.x * k - pr / 2), Math.round(p.y * k - pr), pr, pr);
    // 나 (깜빡임)
    const mr = Math.round(4 * dpr);
    const mx = Math.round(me.x * k - mr / 2);
    const my = Math.round(me.y * k - mr);
    g.fillStyle = C.edge;
    g.fillRect(mx - dpr, my - dpr, mr + 2 * dpr, mr + 2 * dpr);
    g.fillStyle = blink ? C.me : "#fff4dc";
    g.fillRect(mx, my, mr, mr);
  }
}

/** 큰 지도 (시트 안). 이름표를 누르면 onGo. 돌려주는 함수를 1초마다 부르면 그림·사람 수가 새로 고쳐진다 */
export function buildMap(
  body: HTMLElement,
  art: HTMLCanvasElement,
  me: Avatar,
  peers: () => Iterable<Avatar>,
  onGo: (s: SpotDef) => void,
): () => void {
  const hint = document.createElement("p");
  hint.className = "soon";
  hint.textContent = "가고 싶은 곳을 누르면 걸어가요.";
  body.append(hint);
  const rooms: { zone: Zone; cv: HTMLCanvasElement; box: HTMLElement; count: HTMLElement; mine: HTMLElement }[] = [];
  for (const zone of ["reading", "lounge"] as Zone[]) {
    const wrap = document.createElement("section");
    wrap.className = "map-room";
    const head = document.createElement("h3");
    head.className = "map-head";
    head.textContent = zone === "reading" ? "열람실" : "라운지";
    const count = document.createElement("span");
    head.append(count);
    const box = document.createElement("div");
    box.className = "map-box";
    const cv = document.createElement("canvas");
    cv.setAttribute("aria-hidden", "true");
    box.append(cv);
    const { x0, x1 } = ZONES[zone];
    for (const s of SPOTS) {
      const c = center(s);
      if (zoneAt(c.x) !== zone || c.x < x0 || c.x > x1) continue;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pin";
      b.dataset.spot = s.id;
      b.dataset.x = String(c.x - x0);
      b.dataset.y = String(c.y);
      b.textContent = pinLabel(s);
      b.addEventListener("click", () => onGo(s));
      box.append(b);
    }
    const mine = document.createElement("span");
    mine.className = "map-me";
    mine.textContent = "나";
    mine.setAttribute("aria-hidden", "true");
    box.append(mine);
    wrap.append(head, box);
    body.append(wrap);
    rooms.push({ zone, cv, box, count, mine });
  }

  // 자리 잡기: 상자 너비에 맞춰 그림 크기를 정하고, 이름표는 상자 밖으로 나가지 않게
  const place = (el: HTMLElement, x: number, y: number, W: number, H: number) => {
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    el.style.left = `${Math.round(Math.min(W - w - 2, Math.max(2, x - w / 2)))}px`;
    el.style.top = `${Math.round(Math.min(H - h - 2, Math.max(2, y - h / 2)))}px`;
  };
  let laidW = 0;
  const layout = () => {
    for (const r of rooms) {
      const { x0, x1 } = ZONES[r.zone];
      const W = r.box.clientWidth;
      const H = Math.round((W * ROOM_H) / (x1 - x0));
      r.box.style.height = `${H}px`;
      const dpr = window.devicePixelRatio || 1;
      r.cv.width = Math.round(W * dpr);
      r.cv.height = Math.round(H * dpr);
      r.cv.style.width = `${W}px`;
      r.cv.style.height = `${H}px`;
      const k = W / (x1 - x0);
      r.box.querySelectorAll<HTMLElement>(".pin").forEach((p) => place(p, Number(p.dataset.x) * k, Number(p.dataset.y) * k, W, H));
    }
    laidW = rooms[0].box.clientWidth;
  };

  const refresh = () => {
    if (rooms[0].box.clientWidth !== laidW) layout();
    const all = [me, ...peers()];
    for (const r of rooms) {
      const { x0, x1 } = ZONES[r.zone];
      const g = r.cv.getContext("2d")!;
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = "high";
      g.drawImage(art, A(x0), 0, A(x1 - x0), ART_H, 0, 0, r.cv.width, r.cv.height);
      const n = all.filter((a) => zoneAt(a.x) === r.zone).length;
      r.count.textContent = n ? ` · ${n}명` : "";
      const here = zoneAt(me.x) === r.zone;
      r.mine.hidden = !here;
      if (here) {
        // '나'는 머리 위에. 이름표와 겹치면 발 아래 → 왼쪽 → 오른쪽 순서로 비켜 선다
        const W = r.box.clientWidth;
        const H = r.box.clientHeight;
        const k = W / (x1 - x0);
        const mx = (me.x - x0) * k;
        const pins = [...r.box.querySelectorAll<HTMLElement>(".pin")];
        const hits = () => {
          const a = { l: r.mine.offsetLeft, t: r.mine.offsetTop, r: r.mine.offsetLeft + r.mine.offsetWidth, b: r.mine.offsetTop + r.mine.offsetHeight };
          return pins.some((p) => a.l < p.offsetLeft + p.offsetWidth && a.r > p.offsetLeft && a.t < p.offsetTop + p.offsetHeight && a.b > p.offsetTop);
        };
        const w = r.mine.offsetWidth;
        const tries: [number, number][] = [
          [mx, (me.y - 16) * k],
          [mx, (me.y + 4) * k],
          [mx - 14 * k - w / 2, (me.y - 8) * k],
          [mx + 14 * k + w / 2, (me.y - 8) * k],
        ];
        for (const [x, y] of tries) {
          place(r.mine, x, y, W, H);
          if (!hits()) break;
        }
        if (hits()) place(r.mine, tries[0][0], tries[0][1], W, H);
      }
    }
  };
  layout();
  refresh();
  return refresh;
}
