// 휴앤서관 Worker: /ws 만 여기서 처리하고(열람실로 연결), 나머지는 정적 파일(dist/).

import { MAX_ROOMS } from "../src/shared/protocol";

export { Room } from "./room";

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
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
