# 앱 아이콘 만들기: 상태 아이콘 "읽기"(펼친 책, 9x7 글자 격자)를 정수배로 키워 스탠드 불빛 바탕에 놓는다.
# 사용: python3 scripts/icons.py  → public/icon-192.png, icon-512.png, icon-maskable-512.png
from PIL import Image

ROWS = [
    ".ooo.ooo.",
    "onnnonnno",
    "onNnonNno",
    "onnnonnno",
    "onNnonNno",
    "ooooooooo",
]
PAL = {"o": "#3a2b2f", "n": "#fffaf0", "N": "#e6dcc8"}
BG = "#ffd98c"


def make(size: int, scale: int, path: str) -> None:
    im = Image.new("RGBA", (size, size), BG)
    w, h = len(ROWS[0]) * scale, len(ROWS) * scale
    ox, oy = (size - w) // 2, (size - h) // 2
    for y, row in enumerate(ROWS):
        for x, ch in enumerate(row):
            if ch in PAL:
                im.paste(PAL[ch], (ox + x * scale, oy + y * scale, ox + (x + 1) * scale, oy + (y + 1) * scale))
    im.save(path)
    print(path)


make(192, 18, "public/icon-192.png")
make(512, 48, "public/icon-512.png")
make(512, 40, "public/icon-maskable-512.png")  # 안드로이드가 둥글게 잘라도 책이 남도록 작게
