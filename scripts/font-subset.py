#!/usr/bin/env python3
"""갈무리11 글꼴에서 휴앤서관이 쓰는 글자만 남겨 src/ui/fonts/Galmuri11.woff2 로 저장한다 (접속 속도).

남기는 글자
  - 영문·숫자·문장 부호, 자주 쓰는 기호(화살표·도형·음표 등), 한글 자모(ㄱ~ㅎ, ㅏ~ㅣ: 입력 중 글자)
  - KS X 1001 의 한글 2,350자와 특수 문자 (한자는 뺌): 책 제목·의견처럼 밖에서 오는 글도 대부분 들어감
  - 코드·화면·서가 본문에 실제로 나오는 모든 글자 (위 목록 밖이어도)
없는 글자는 브라우저가 기기 글꼴로 대신 그린다 (CSS font-family 의 sans-serif).

글꼴 라이선스: SIL Open Font License 1.1 (예약 글꼴 이름 없음) → 일부만 남긴 판도 같은 라이선스로 배포 가능.
저작권 표시와 라이선스(이름 표)는 그대로 남긴다 (--name-IDs='*'). 안내는 public/licenses.txt.

쓰는 법: pip install fonttools brotli && python3 scripts/font-subset.py
화면에 새 글자(기호 등)를 넣었는데 기기 글꼴로 보이면 이 스크립트를 다시 돌린다.
"""
import glob
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "node_modules/galmuri/dist/Galmuri11.woff2")
OUT = os.path.join(ROOT, "src/ui/fonts/Galmuri11.woff2")

chars: set[str] = set()


def add_range(a: int, b: int) -> None:
    chars.update(chr(c) for c in range(a, b + 1))


add_range(0x20, 0x7E)  # 영문·숫자·부호
add_range(0xA0, 0xFF)  # 라틴-1 부호 (· × ÷ 등)
add_range(0x2010, 0x206F)  # 일반 문장 부호 (— … ‘ ’ “ ” ※ 등)
add_range(0x2190, 0x21FF)  # 화살표
add_range(0x2460, 0x24FF)  # 동그라미 숫자 ①
add_range(0x2500, 0x25FF)  # 선·도형 (─ ■ □ ▶ ○ ● 등)
add_range(0x2600, 0x26FF)  # 기호 (☆ ★ ♪ ♥ ☕ 등)
add_range(0x3000, 0x303F)  # 한중일 부호 (「 」 『 』 〈 〉 등)
add_range(0x3131, 0x318E)  # 한글 호환 자모 (입력 중 ㄱ ㅏ)
add_range(0xFF01, 0xFF5E)  # 전각 부호

# KS X 1001: 특수 문자 행(0xA1~0xAC)과 한글 2,350자(0xB0~0xC8). 한자(0xCA~)는 뺀다
for lead in list(range(0xA1, 0xAD)) + list(range(0xB0, 0xC9)):
    for trail in range(0xA1, 0xFF):
        try:
            chars.add(bytes([lead, trail]).decode("euc_kr"))
        except UnicodeDecodeError:
            pass

# 코드·화면·서가 본문에 실제로 나오는 글자
patterns = ["index.html", "src/**/*.ts", "src/**/*.css", "src/**/*.json", "public/books/*.json", "public/manifest.webmanifest"]
for pat in patterns:
    for path in glob.glob(os.path.join(ROOT, pat), recursive=True):
        with open(path, encoding="utf-8") as f:
            chars.update(f.read())

chars = {c for c in chars if ord(c) >= 0x20}
text_file = os.path.join(ROOT, "node_modules/.font-subset-chars.txt")
with open(text_file, "w", encoding="utf-8") as f:
    f.write("".join(sorted(chars)))

os.makedirs(os.path.dirname(OUT), exist_ok=True)
subprocess.run(
    [
        sys.executable, "-m", "fontTools.subset", SRC,
        f"--text-file={text_file}",
        "--flavor=woff2",
        "--layout-features=*",
        "--name-IDs=*",
        "--name-languages=*",
        "--notdef-outline",
        f"--output-file={OUT}",
    ],
    check=True,
)
print(f"{len(chars)} 글자 → {OUT} ({os.path.getsize(OUT) // 1024}KB, 원본 {os.path.getsize(SRC) // 1024}KB)")
