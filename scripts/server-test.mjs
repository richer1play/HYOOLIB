// 열람실 서버 규칙 시험: 로컬 서버(wrangler dev, 기본 http://localhost:8787)에 직접 접속해 본다.
// 사용: npm run dev:full 을 켜 둔 상태에서  node scripts/server-test.mjs [주소]
const BASE = (process.argv[2] ?? "http://localhost:8787").replace(/^http/, "ws");
const ORIGIN = (process.argv[2] ?? "http://localhost:8787").replace(/\/$/, "");
let failed = 0;
const ok = (cond, label) => {
  console.log(`${cond ? "통과" : "실패"}  ${label}`);
  if (!cond) failed++;
};

function open(room, name = "조용한 책갈피", look = [0, 0, 0]) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${BASE}/ws?room=${room}`, { headers: { Origin: ORIGIN } });
    const inbox = [];
    const waiters = [];
    ws.onmessage = (e) => {
      const m = e.data === "pong" ? { t: "pong" } : JSON.parse(e.data);
      const i = waiters.findIndex((w) => w.pred(m));
      if (i >= 0) waiters.splice(i, 1)[0].resolve(m);
      else inbox.push(m);
    };
    const client = {
      ws,
      closed: new Promise((r) => (ws.onclose = (e) => r(e.code))),
      send: (m) => ws.send(typeof m === "string" ? m : JSON.stringify(m)),
      next: (pred, ms = 3000) => {
        const i = inbox.findIndex(pred);
        if (i >= 0) return Promise.resolve(inbox.splice(i, 1)[0]);
        return new Promise((res) => {
          const w = { pred, resolve: res };
          waiters.push(w);
          setTimeout(() => {
            const j = waiters.indexOf(w);
            if (j >= 0) {
              waiters.splice(j, 1);
              res(null);
            }
          }, ms);
        });
      },
      hello: () => client.send({ t: "hello", name, look }),
    };
    ws.onopen = () => resolve(client);
    ws.onerror = (e) => reject(new Error("연결 실패: " + (e.message ?? e.type)));
  });
}

const room = 40 + Math.floor(Math.random() * 9); // 다른 시험과 안 겹치게

// 1) 둘이 들어와서 서로 보이는지
const a = await open(room, "조용한 책갈피");
a.hello();
const wa = await a.next((m) => m.t === "welcome");
ok(wa && wa.peers.length === 0 && wa.room === room, "첫 사람: 환영 메시지, 열람실 번호, 빈 방");

const b = await open(room, "포근한 연필", [1, 2, 3]);
b.hello();
const wb = await b.next((m) => m.t === "welcome");
ok(wb && wb.peers.length === 1 && wb.peers[0].name === "조용한 책갈피", "두 번째 사람: 먼저 온 사람이 보임");
const joined = await a.next((m) => m.t === "join");
ok(joined?.peer.name === "포근한 연필" && joined.peer.look.join() === "1,2,3", "먼저 온 사람: 새 사람 입장 알림");

// 2) 좌석 예약
a.send({ t: "sit", seat: "t1n2" });
const sat = await b.next((m) => m.t === "sit");
ok(sat?.seat === "t1n2" && sat.id === wa.id, "앉으면 다른 사람에게 알림");
b.send({ t: "sit", seat: "t1n2" });
const taken = await b.next((m) => m.t === "seatTaken");
ok(taken?.seat === "t1n2", "이미 앉은 자리는 '자리 있음' 응답");
a.send({ t: "status", s: "studying" });
ok((await b.next((m) => m.t === "status"))?.s === "studying", "상태 바꾸면 알림");
a.send({ t: "status", s: "reading", book: "jindallae" });
const rd = await b.next((m) => m.t === "status");
ok(rd?.s === "reading" && rd.book === "jindallae", "서가 작품을 읽으면 작품 id 도 전달");
a.send({ t: "status", s: "reading", book: "아무 책" });
ok((await b.next((m) => m.t === "status", 800)) === null, "목록에 없는 작품 id 는 무시");

// 3) 손 흔들기 / 차 건네기 + 빈도 제한
b.send({ t: "emote", k: "tea", to: wa.id });
const tea = await a.next((m) => m.t === "emote");
ok(tea?.k === "tea" && tea.to === wa.id && tea.id === wb.id, "차 건네기 전달");
b.send({ t: "emote", k: "wave" });
ok((await a.next((m) => m.t === "emote", 800)) === null, "1.5초 안에 또 보내면 무시");

// 4) 이상한 입력은 무시
const c = await open(room);
c.send({ t: "hello", name: "아무 말이나 써 보기", look: [0, 0, 0] });
ok((await c.next((m) => m.t === "welcome", 800)) === null, "목록에 없는 이름은 입장 거부");
c.send({ t: "hello", name: "졸린 부엉이", look: [0, 0, 999] });
ok((await c.next((m) => m.t === "welcome", 800)) === null, "범위 밖 꾸미기 번호는 거부");
c.send("ping");
ok((await c.next((m) => m.t === "pong"))?.t === "pong", "ping → pong (서버를 깨우지 않는 연결 유지)");
c.ws.close();

// 4-2) 다시 연결: 열쇠는 본인에게만, 내 열쇠로 다시 붙으면 예전 연결(휴대폰이 잠들며 남긴 '유령')을 바로 정리
ok(/^[0-9a-f]{32}$/.test(wa.key ?? "") && wa.key !== wb.key && !JSON.stringify(joined).includes(wb.key), "연결 열쇠는 본인에게만 (다른 사람에게 가는 입장 알림엔 없음)");
const g = await open(room, "졸린 부엉이");
g.hello();
const wg = await g.next((m) => m.t === "welcome");
await a.next((m) => m.t === "join" && m.peer.id === wg.id);
g.send({ t: "sit", seat: "t2n1" });
await a.next((m) => m.t === "sit" && m.id === wg.id);
const g2 = await open(room, "졸린 부엉이");
g2.send({ t: "hello", name: "졸린 부엉이", look: [0, 0, 0], re: true, was: "0".repeat(32) });
const wg2 = await g2.next((m) => m.t === "welcome");
await a.next((m) => m.t === "join" && m.peer.id === wg2?.id);
ok(wg2 && (await a.next((m) => m.t === "leave", 600)) === null, "모르는 열쇠로는 아무도 정리되지 않음");
g2.ws.close();
await a.next((m) => m.t === "leave" && m.id === wg2.id);
const g3 = await open(room, "졸린 부엉이");
g3.send({ t: "hello", name: "졸린 부엉이", look: [0, 0, 0], re: true, was: wg.key });
const wg3 = await g3.next((m) => m.t === "welcome");
const gone = await a.next((m) => m.t === "leave" && m.id === wg.id);
g3.send({ t: "sit", seat: "t2n1" });
const reSat = await a.next((m) => m.t === "sit" && m.id === wg3?.id);
ok(gone && (await g.closed) === 4008 && !wg3.peers.some((p) => p.id === wg.id) && reSat?.seat === "t2n1", "내 열쇠로 다시 붙으면 예전 연결은 바로 정리되고 내 자리에 다시 앉음");
g3.ws.close();
await a.next((m) => m.t === "leave" && m.id === wg3.id);

// 5) 나가면 알림
b.ws.close();
ok((await a.next((m) => m.t === "leave"))?.id === wb.id, "나가면 다른 사람에게 알림");

// 6) 정원 16명: 17번째는 'full'
const full = [a];
for (let i = 1; i < 16; i++) {
  const p = await open(room, "작은 구름");
  p.hello();
  await p.next((m) => m.t === "welcome");
  full.push(p);
}
const extra = await open(room, "작은 구름");
const fm = await extra.next((m) => m.t === "full");
ok(fm?.room === room && (await extra.closed) === 4001, "17번째 사람은 '꽉 참' 안내 후 연결 종료");

// 7) 너무 많이 보내면 끊김
const spam = full[1];
for (let i = 0; i < 60; i++) spam.send({ t: "move", x: 100, y: 150 });
ok((await spam.closed) === 4008, "10초에 40개 넘게 보내면 연결 종료");

full.forEach((p) => p.ws.close());

// 8) 인사 없이 자리만 차지하는 연결은 15초 뒤 정리
const silent = await open(room + 1);
ok((await silent.closed) === 4002, "인사 없이 15초 지나면 연결 정리");
console.log(failed ? `\n${failed}개 실패` : "\n서버 규칙 시험 모두 통과");
process.exit(failed ? 1 : 0);
