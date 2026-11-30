# 서가 작품 원문 받기: src/shared/catalog.json 의 목록대로 위키문헌에서 받아 public/books/<id>.json 으로 저장한다.
# 사용: python3 scripts/fetch-books.py                 (이미 받은 작품은 건너뜀)
#       python3 scripts/fetch-books.py --force         (모두 다시)
#       python3 scripts/fetch-books.py --only=nim,memil (몇 편만 다시)
#
# - API(api.php)는 요청 제한(429)에 자주 걸려서, 일반 문서 주소를 쓴다:
#   원문 위키 문법 = index.php?action=raw, 원본 스캔에서 끌어오는 페이지 = 문서 화면(HTML).
#   요청 사이 4초를 쉬고, 429 면 기다렸다가 다시.
# - 시 페이지에 "현대어"와 "원문"(옛한글)이 함께 있으면 현대어 쪽만 쓴다.
#   현대어 표기는 위키문헌 편집 결과라 CC BY-SA 4.0 으로 출처를 표시한다 (화면 아래쪽).
# - 작가 사후 70년 이상(또는 1962년 이전 사망으로 보호기간이 끝난) 작품만 목록에 넣는다.
import json, os, re, sys, time, urllib.parse, urllib.request
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://ko.wikisource.org"
UA = "hyoolib-dev/0.1 (small reading prototype; low volume)"
_last = 0.0


def get(url):
    global _last
    for attempt in range(6):
        wait = 4 - (time.time() - _last)
        if wait > 0:
            time.sleep(wait)
        _last = time.time()
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode("utf-8")
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(20 * (attempt + 1))
                continue
            if e.code == 404:
                return None
            raise
    raise RuntimeError("요청 제한(429)이 풀리지 않음")


def page_url(title, **q):
    path = "/wiki/" + urllib.parse.quote(title.replace(" ", "_"))
    return SITE + path + ("?" + urllib.parse.urlencode(q) if q else "")


def strip_templates(s):
    # 안쪽부터 {{...}} 를 반복해서 지운다 (중첩 대비)
    prev = None
    while prev != s:
        prev = s
        s = re.sub(r"\{\{[^{}]*\}\}", "", s)
    return s


def clean(wiki, title):
    w = wiki.replace("\r", "")
    license_m = re.search(r"\{\{(PD-[^}|]*)", w)
    license_tag = license_m.group(1) if license_m else "?"
    # 본문 뒤에 붙는 문단(라이선스, 바깥 고리 등)은 버린다
    w = re.split(r"\n==\s*(?:라이선스|바깥 고리|외부 링크|같이 보기|각주)\s*==", w)[0]
    # "== 현대어 ==" 문단이 따로 있으면 그것만
    modern = re.search(r"\n==\s*현대어\s*==\s*\n(.*?)(?=\n==[^=]|\Z)", w, re.S)
    if modern:
        w = modern.group(1)
    # 현대어/원문 두 칸이면 현대어만
    elif "'''현대어'''" in w:
        w = w.split("'''현대어'''", 1)[1]
        w = re.split(r"\{\{Multicol-break\}\}|'''원문'''", w)[0]
    w = re.sub(r"<ref[^>]*?/>|<ref[^>]*>.*?</ref>", "", w, flags=re.S)
    w = strip_templates(w)
    w = re.sub(r"<center>.*?</center>", "", w, flags=re.S)
    w = re.sub(r"<big>\s*" + re.escape(title) + r"\s*</big>", "", w)
    w = re.sub(r"<br\s*/?>", "\n", w)
    w = re.sub(r"</?[a-zA-Z][^>]*>", "", w)  # 남은 태그 (poem, big, span ...)
    w = re.sub(r"\[\[(?:분류|Category):[^\]]*\]\]", "", w)
    w = re.sub(r"\[\[[^\]|]*\|([^\]]*)\]\]", r"\1", w)
    w = re.sub(r"\[\[([^\]]*)\]\]", r"\1", w)
    w = re.sub(r"'{2,}", "", w)
    w = re.sub(r"^=+\s*(.*?)\s*=+\s*$", r"\1", w, flags=re.M)  # 소제목 줄은 글자만
    lines = [ln.rstrip() for ln in w.split("\n")]
    text = "\n".join(lines)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    return text, license_tag


class _PagesText(HTMLParser):
    """원본 스캔에서 끌어오는(<pages>) 페이지: 화면 결과 HTML 에서 본문만 뽑는다.
    첫 시 본문(div.poem) 앞의 가운데 정렬 머리글(제목·시집 이름)은 건너뛴다."""

    def __init__(self):
        super().__init__()
        self.depth = 0  # prp-pages-output 안쪽 깊이 (0 = 밖)
        self.skip = 0  # 건너뛰는 요소 깊이
        self.seen_poem = False
        self.out = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        cls = a.get("class") or ""
        if self.depth == 0:
            if "prp-pages-output" in cls:
                self.depth = 1
            return
        self.depth += 1
        if self.skip:
            self.skip += 1
            return
        if "poem" in cls.split():
            self.seen_poem = True
        centered = "text-align:center" in (a.get("style") or "").replace(" ", "")
        if "ws-noexport" in cls or "pagenum" in cls or (centered and not self.seen_poem):
            self.skip = 1
            return
        if tag == "br":
            self.out.append("\n")

    def handle_startendtag(self, tag, attrs):
        if self.depth and not self.skip and tag == "br":
            self.out.append("\n")

    def handle_endtag(self, tag):
        if self.depth == 0:
            return
        self.depth -= 1
        if self.skip:
            self.skip -= 1
            return
        if tag in ("p", "div"):
            self.out.append("\n\n")

    def handle_data(self, data):
        if self.depth and not self.skip:
            self.out.append(data.replace("\n", ""))


def text_from_pages_html(html):
    p = _PagesText()
    p.feed(html)
    text = "".join(p.out).replace("​", "")
    lines = [ln.strip() for ln in text.split("\n")]
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()


def main():
    force = "--force" in sys.argv
    only = next((a.split("=", 1)[1].split(",") for a in sys.argv if a.startswith("--only=")), None)
    catalog = json.load(open(os.path.join(ROOT, "src/shared/catalog.json"), encoding="utf-8"))
    out_dir = os.path.join(ROOT, "public/books")
    os.makedirs(out_dir, exist_ok=True)
    for book in catalog:
        if only and book["id"] not in only:
            continue
        path = os.path.join(out_dir, book["id"] + ".json")
        if os.path.exists(path) and not force and not only:
            print("건너뜀", book["id"])
            continue
        page = book["page"]
        wiki = get(page_url(page, action="raw"))
        if wiki is None:
            print("실패", book["id"], "문서 없음:", page)
            continue
        text, license_tag = clean(wiki, book["title"])
        if not text.strip() and "<pages " in wiki:  # 원본 스캔에서 끌어오는 페이지 → 문서 화면에서 본문
            text = text_from_pages_html(get(page_url(page)) or "")
        if not text.strip():
            print("본문 없음", book["id"], "— 건너뜀")
            continue
        data = {
            "id": book["id"],
            "text": text,
            "source": {
                "name": "위키문헌",
                "page": page,
                "url": "https://ko.wikisource.org/wiki/" + urllib.parse.quote(page.replace(" ", "_")),
                "license": "CC BY-SA 4.0",
                "original": license_tag,
            },
        }
        json.dump(data, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        first = text.split("\n")[0][:40]
        print(f"받음 {book['id']:<14} {len(text):>6}자  {license_tag:<12} 첫 줄: {first}")


if __name__ == "__main__":
    main()
