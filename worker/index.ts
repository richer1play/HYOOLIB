// 휴앤서관 Worker: /ws 만 여기서 처리하고(열람실로 연결), 나머지는 정적 파일(dist/).

import { MAX_ROOMS } from "../src/shared/protocol";

export { Room } from "./room";
export { Lobby } from "./lobby";

// /api/rooms 응답을 이 Worker 안에서 잠깐 기억해 둔다 → 입장 화면을 여는 사람이 많아도 안내 데스크는 덜 깨운다
const LOBBY_CACHE_MS = 10_000;
let lobbyCache: { at: number; body: string } | null = null;

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/rooms") {
      // 열람실 목록과 오늘의 숫자 (안내 데스크)
      if (!lobbyCache || Date.now() - lobbyCache.at > LOBBY_CACHE_MS) {
        lobbyCache = { at: Date.now(), body: JSON.stringify(await env.LOBBY.getByName("lobby").snapshot()) };
      }
      return new Response(lobbyCache.body, {
        headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
      });
    }
    if (url.pathname !== "/ws") return env.ASSETS.fetch(request);

    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("열람실 연결 전용 주소예요.", { status: 426 });
    }
    // 다른 사이트에서 몰래 붙는 것을 막는다 (같은 주소에서 연 페이지만)
    const origin = request.headers.get("Origin");
    if (origin) {
      try {
        if (new URL(origin).host !== url.host) return new Response("forbidden", { status: 403 });
      } catch {
        return new Response("forbidden", { status: 403 });
      }
    }

    const n = Math.min(MAX_ROOMS, Math.max(1, Math.floor(Number(url.searchParams.get("room")) || 1)));
    const forward = new URL(request.url);
    forward.searchParams.set("room", String(n));
    return env.ROOMS.getByName(`room-${n}`).fetch(new Request(forward, request));
  },
} satisfies ExportedHandler<Env>;
