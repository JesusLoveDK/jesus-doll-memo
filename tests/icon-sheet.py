# 아이콘 점검. icons/의 PNG를 기기마다 잘리고 줄어드는 모양으로 그려 한 장의 그림으로 만든다.
# 진짜 기기 화면이 아니라 각 기기의 규칙(안드로이드의 마스크와 안전 영역, iOS의 둥근 모서리, 맥 Dock, 윈도우의 작은 크기)을 흉내 낸 것이다.
#
# 쓰는 법: python3 tests/icon-sheet.py [결과 파일]   (Pillow가 있어야 한다. 기본 결과: /tmp/jdm-icon-sheet.png)
import os, sys
from PIL import Image, ImageDraw, ImageFont

ICONS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'icons')
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/jdm-icon-sheet.png'
FONT = next((f for f in ['/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', '/System/Library/Fonts/AppleSDGothicNeo.ttc', 'C:/Windows/Fonts/malgun.ttf'] if os.path.exists(f)), None)
font = ImageFont.truetype(FONT, 18) if FONT else ImageFont.load_default()
small = ImageFont.truetype(FONT, 14) if FONT else ImageFont.load_default()
S, PAD = 150, 24

def icon(name, size=S): return Image.open(os.path.join(ICONS, name)).convert('RGBA').resize((size, size), Image.LANCZOS)
def circle(d=1.0):
    m = Image.new('L', (S, S), 0); r = S * d / 2; ImageDraw.Draw(m).ellipse((S / 2 - r, S / 2 - r, S / 2 + r, S / 2 + r), fill=255); return m
def rounded(r):
    m = Image.new('L', (S, S), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, S - 1, S - 1), radius=r, fill=255); return m
def squircle(n):  # |x|^n + |y|^n <= 1. n=5는 iOS의 아이콘 모양, n=4는 안드로이드의 둥근 사각에 가깝다
    big = S * 4; m = Image.new('L', (big, big), 0); px = m.load()
    for y in range(big):
        v = abs((y + .5) / big * 2 - 1); u = (1 - v ** n) ** (1 / n)
        for x in range(int((1 - u) / 2 * big), int((1 + u) / 2 * big)): px[x, y] = 255
    return m.resize((S, S), Image.LANCZOS)
def teardrop():
    m = Image.new('L', (S, S), 0); d = ImageDraw.Draw(m); d.ellipse((0, 0, S, S), fill=255); d.rectangle((S / 2, S / 2, S, S), fill=255); return m
def masked(im, m, bg=None):
    base = Image.new('RGBA', im.size, bg or (0, 0, 0, 0)); base.alpha_composite(im)
    out = Image.new('RGBA', im.size, (0, 0, 0, 0)); out.paste(base, (0, 0), m); return out
def pixels(name, px, bg):  # 작은 크기 그대로를 3배로 키워 픽셀이 보이게
    c = Image.new('RGBA', (S, S), bg); t = Image.open(os.path.join(ICONS, name)).convert('RGBA').resize((px, px), Image.LANCZOS)
    big = t.resize((px * 3, px * 3), Image.NEAREST); c.alpha_composite(big, ((S - px * 3) // 2, (S - px * 3) // 2)); return c

mk = icon('maskable-512.png')
safe = mk.copy(); r = S * .4; ImageDraw.Draw(safe).ellipse((S / 2 - r, S / 2 - r, S / 2 + r, S / 2 + r), outline=(255, 0, 0, 255), width=2)
dock = Image.new('RGBA', (S, S), (0, 0, 0, 0)); dock.alpha_composite(icon('mac-512.png'))
rows = [
    ('안드로이드 홈 화면 (maskable-512)', [(masked(mk, circle()), '원'), (masked(mk, squircle(4)), '둥근 사각'), (masked(mk, rounded(int(S * .12))), '사각'),
                                         (masked(mk, teardrop()), '물방울'), (safe, '안전 영역(빨간 원)'), (masked(mk, circle(.8)), '가장 많이 잘릴 때')]),
    ('아이폰·아이패드 홈 화면', [(masked(icon('apple-touch-icon.png'), squircle(5)), 'apple-touch-icon'),
                               (masked(icon('icon-512.png'), squircle(5), (0, 0, 0, 255)), 'icon-512를 쓸 때')]),
    ('맥 Dock (크롬·사파리 모두 mac 목록)', [(dock, 'mac-512'), (icon('mac-1024.png'), 'mac-1024')]),
    ('윈도우 작업 표시줄·브라우저 탭 (3배 확대)', [(pixels('small-16.png', 16, (32, 32, 32, 255)), 'small-16'), (pixels('small-32.png', 32, (32, 32, 32, 255)), 'small-32'),
                                               (pixels('small-48.png', 48, (32, 32, 32, 255)), 'small-48'), (pixels('small-32.png', 32, (243, 243, 243, 255)), '밝은 바탕 32'),
                                               (pixels('icon-192.png', 32, (32, 32, 32, 255)), '참고: 예전(전체 그림) 32')]),
]
W = PAD + 6 * (S + PAD); H = PAD + len(rows) * (S + 80)
sheet = Image.new('RGBA', (W, H), (236, 238, 240, 255)); d = ImageDraw.Draw(sheet); y = PAD
for title, items in rows:
    d.text((PAD, y), title, font=font, fill=(30, 30, 30)); y += 30
    for i, (im, label) in enumerate(items):
        x = PAD + i * (S + PAD); sheet.alpha_composite(im, (x, y))
        w = d.textlength(label, font=small); d.text((x + (S - w) / 2, y + S + 4), label, font=small, fill=(60, 60, 60))
    y += S + 50
sheet.convert('RGB').save(OUT)
print(OUT)
