# 인스타그램 카드(1080x1350, 4:5) 11장을 HTML 한 장에 만든다. 한 장씩 PNG로 찍는 것은 make.cjs가 한다.
# 쓰는 법: python3 ig.py 작업폴더   (make.cjs가 부른다)
# 작업폴더에는 make.cjs가 만든 info.json, shots-ig/(스크린샷), cover-icon.png가 있어야 한다.
# 카드의 글은 아래 S에 있다. 카드를 더하거나 빼면 N도 고친다.
import io, json, pathlib, sys

import segno

WORK = pathlib.Path(sys.argv[1]).resolve()
INFO = json.loads((WORK / 'info.json').read_text(encoding='utf-8'))
FONTS = pathlib.Path(INFO['fonts'])            # node_modules/@fontsource
URL = INFO['url'].replace('https://', '').rstrip('/')   # 카드 아래에 적는 주소


def qr_svg(url):
    """주소의 QR 코드(SVG). 오류 정정 Q, 모듈 4px, 여백 없음, 앱의 초록색. 크기는 viewBox로만 적어 CSS의 너비를 따르게 한다. build.py와 같다."""
    b = io.BytesIO()
    segno.make(url, error='q', micro=False).save(b, kind='svg', scale=4, border=0, dark='#2e5e4e', xmldecl=False, omitsize=True)
    return b.getvalue().decode()


QR = qr_svg(INFO['url'])
N = 11


def top(i):
    return (f'<div class="top"><span class="brand"><img src="cover-icon.png" alt="">예수님 인형 메모지</span>'
            f'<span class="pg">{i} / {N}</span></div>')


def foot():
    return f'<div class="foot"><span>{URL}</span></div>'


def head(num, title, sub):
    return f'<div class="head"><h2><i>{num}</i>{title}</h2><p class="sub">{sub}</p></div>'


def cards(items):
    return '<div class="cards">' + ''.join(
        f'<div class="card"><b class="n">{k + 1}</b><div><h3>{t}</h3><p>{d}</p></div></div>' for k, (t, d) in enumerate(items)) + '</div>'


def phone_slide(i, num, title, sub, img, items):
    return (f'<section class="slide">{top(i)}{head(num, title, sub)}'
            f'<div class="body"><figure class="phone"><img src="shots-ig/{img}.png" alt=""></figure>{cards(items)}</div>{foot()}</section>')


S = []
# 1. 표지
S.append(f'''<section class="slide cover">{top(1)}
  <div class="cover-main">
    <img class="cover-icon" src="cover-icon.png" alt="">
    <h1>예수님 인형 메모지</h1>
    <p class="tag">언제나 함께, 임마누엘</p>
    <p class="tag2">할 일 · 달력 · 메모지를 한 창에</p>
    <div class="chips"><span>가입 없이</span><span>인터넷 없이도</span><span>휴대폰 · 컴퓨터</span></div>
  </div>
  <div class="swipe">사용법, 옆으로 넘겨 보세요 <span>→</span></div>
</section>''')

# 2. 시작하기
S.append(f'''<section class="slide">{top(2)}{head(1, '주소 하나로 시작해요', '가입도 로그인도 없어요. 한 번 열면 인터넷 없이도 열려요.')}
  <div class="start">
    <div class="qr-card"><div class="qr">{QR}</div><div><p class="qr-cap">카메라로 비추면 바로 열려요</p><p class="url">jesuslovedk.github.io/<br>jesus-doll-memo</p></div></div>
    <div class="cards plat">
      <div class="card"><b class="n">📱</b><div><h3>아이폰</h3><p>사파리 → 공유 버튼 → <em>홈 화면에 추가</em></p></div></div>
      <div class="card"><b class="n">🤖</b><div><h3>안드로이드</h3><p>크롬 → 메모지 설정 → <em>홈 화면에 추가</em></p></div></div>
      <div class="card"><b class="n">💻</b><div><h3>컴퓨터</h3><p>크롬·엣지 → 메모지 설정 → <em>이 컴퓨터에 설치</em></p></div></div>
    </div>
  </div>{foot()}
</section>''')

S.append(phone_slide(3, 2, '할 일', '오늘 할 일을 적고, 하나씩 지워 가요.', 'todo', [
    ('적기', "아래 칸에 쓰고 '추가'"),
    ('완료', '동그라미를<br>톡 누르면 끝'),
    ('고치기 · 지우기', '연필과 × 버튼'),
    ('다 마치면', "인형이 깡충,<br>'오늘도 수고했어요'"),
]))
S.append(phone_slide(4, 3, '지난 할 일 알림', '어제 못 한 일도 놓치지 않게', 'remind', [
    ('다음 날 처음 열면', '못 한 일을<br>한 장에 모아요'),
    ('완료', '했으면 동그라미'),
    ('오늘로', '오늘 목록으로 옮겨요'),
    ('보류', '미뤄 두고<br>알림에서 빼요'),
]))
S.append(phone_slide(5, 4, '달력', '한 달을 한눈에', 'cal', [
    ('빨간 숫자', '일요일과 공휴일, 대체공휴일'),
    ('금색 별', '부활절, 성탄절 같은 교회 절기'),
    ('작은 점', '할 일이 있는 날'),
    ('두 번 톡', '그날의 할 일로 가요'),
]))
S.append(phone_slide(6, 5, '메모지', '날짜와 상관없는 메모 한 장', 'memo', [
    ('기도 제목', '마음에 품은 것을<br>적어 두고'),
    ('장 볼 것 · 연락처', '잊기 쉬운 것도 한 곳에'),
    ('자동 저장', '쓰는 대로 저장,<br>저장 버튼은 없어요'),
]))
S.append(phone_slide(7, 6, '톡, 눌러 보세요', '위쪽 그림 속 인형 · 어린 양 · 십자가', 'doll', [
    ('예수님 인형', "깡충 뛰고<br>'언제나 함께, 임마누엘'"),
    ('어린 양', '선한 목자의 한마디'),
    ('십자가', '대속과 사랑의 한마디'),
    ('풀어 쓴 말씀', '끝에 적힌 장절을<br>성경에서도 찾아보세요'),
]))
S.append(phone_slide(8, 7, '인형 이야기', '인형을 톡톡톡, 세 번 눌러 보세요', 'story', [
    ('세 번 톡톡톡', '이야기 카드가 열려요'),
    ('임마누엘', "'하나님께서 우리와<br>함께 계신다'는 뜻"),
    ('설정에서도', "'예수님 인형 이야기'<br>→ 이야기 보기"),
]))

# 9. 테마
S.append(f'''<section class="slide">{top(9)}{head(8, '계절 따라 바뀌는 그림', "설정 → 테마에서 언제든 바꿀 수 있어요.")}
  <div class="themes">
    <figure><img src="shots-ig/theme-meadow.png" alt=""><figcaption>풀밭</figcaption></figure>
    <figure><img src="shots-ig/theme-snow.png" alt=""><figcaption>눈 오는 날</figcaption></figure>
    <figure><img src="shots-ig/theme-xmas.png" alt=""><figcaption>성탄</figcaption></figure>
  </div>{foot()}
</section>''')

S.append(phone_slide(10, 9, '저장과 백업', '내 기기 안에만 저장돼요', 'settings-top', [
    ('이 기기에만', '서버로 보내지 않아요'),
    ('백업 저장', '지금 내용을<br>파일 하나로'),
    ('새 기기에서', '백업 불러오기로 옮겨요'),
    ('아이폰은', '홈 화면에<br>추가해 두세요'),
]))

# 11. 의견과 인사
S.append(f'''<section class="slide end">{top(11)}{head(10, '의견을 들려주세요', "설정 맨 아래 '의견 보내기'")}
  <div class="body"><figure class="phone"><img src="shots-ig/settings-bottom.png" alt=""></figure>
  {cards([('세 가지 중 골라요', '불편해요, 바라는 점, 좋아요'), ('연락처는', '적지 않아도 돼요'), ('할 일 · 메모는', '보내지 않아요')])}</div>
  <p class="bless">오늘도 주님 안에서 평안한 하루 보내세요</p>{foot()}
</section>''')

FONT_LINKS = ''.join(f'<link rel="stylesheet" href="{(FONTS / f / "index.css").as_uri()}">' for f in ('jua', 'gowun-dodum'))
CSS = '''
:root { --ink:#3B2F27; --soft:#7A6A5C; --line:#E6DCCB; --paper:#FFFDF7; --accent:#2E6B53; --accent-soft:#E3EFE6; --red:#C8443A; }
* { box-sizing: border-box; }
body { margin: 0; background: #888; font-family: "Gowun Dodum", "Noto Sans CJK KR", sans-serif; color: var(--ink); word-break: keep-all; }
.slide { width: 1080px; height: 1350px; margin: 0 0 20px; padding: 56px 64px 48px; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden;
  background: linear-gradient(#DCEEF7 0, #F2F8F0 300px, var(--paper) 520px); position: relative; }
h1, h2, h3, .n, .pg, .brand, .tag, .tag2, .chips span, .swipe, figcaption, .url, .bless, em { font-family: "Jua", "Noto Sans CJK KR", sans-serif; font-weight: 400; font-style: normal; }
.top { display: flex; justify-content: space-between; align-items: center; }
.brand { display: flex; align-items: center; gap: 14px; font-size: 30px; color: var(--accent); }
.brand img { width: 52px; height: 52px; border-radius: 14px; box-shadow: 0 2px 8px rgba(60,40,20,.15); }
.pg { font-size: 28px; color: var(--soft); background: rgba(255,255,255,.8); padding: 6px 20px; border-radius: 999px; }
.head h2 { margin: 0; font-size: 76px; color: var(--accent); display: flex; align-items: center; gap: 22px; line-height: 1.15; }
.head h2 i { font-style: normal; display: inline-grid; place-items: center; width: 74px; height: 74px; border-radius: 50%; background: var(--accent); color: #fff; font-size: 44px; flex: none; }
.head .sub { margin: 14px 0 0; font-size: 36px; color: var(--soft); }
.body { display: flex; gap: 40px; align-items: stretch; }
.phone { margin: 0; flex: none; width: 476px; }
.phone img { display: block; width: 100%; border-radius: 34px; box-shadow: 0 14px 40px -10px rgba(50,40,20,.35); }
.cards { flex: 1; display: flex; flex-direction: column; gap: 20px; }
.card { flex: 1; display: flex; align-items: center; gap: 20px; padding: 18px 24px; background: #fff; border: 2px solid var(--line); border-radius: 26px; box-shadow: 0 4px 14px -8px rgba(60,40,20,.25); }
.n { flex: none; display: grid; place-items: center; width: 60px; height: 60px; border-radius: 50%; background: var(--red); color: #fff; font-size: 34px; }
.card h3 { margin: 0 0 6px; font-size: 40px; color: var(--ink); line-height: 1.2; }
.card p { margin: 0; font-size: 31px; line-height: 1.38; color: var(--soft); }
em { color: var(--accent); }
.foot { display: flex; justify-content: center; padding-top: 18px; border-top: 3px dashed #DCCBAE; font-size: 26px; color: var(--soft); }
/* 표지 */
.cover { background: linear-gradient(#CFE8F5 0, #EAF5EE 55%, var(--paper) 100%); }
.cover-main { display: flex; flex-direction: column; align-items: center; text-align: center; }
.cover-icon { width: 470px; height: 470px; border-radius: 110px; box-shadow: 0 24px 60px -18px rgba(50,40,20,.45); }
.cover h1 { margin: 56px 0 0; font-size: 104px; color: var(--ink); letter-spacing: -1px; }
.tag { margin: 18px 0 0; font-size: 54px; color: var(--accent); }
.tag2 { margin: 12px 0 0; font-size: 36px; color: var(--soft); }
.chips { display: flex; gap: 18px; margin-top: 44px; }
.chips span { font-size: 34px; padding: 12px 28px; border-radius: 999px; background: #fff; border: 2.5px dashed var(--accent); color: var(--accent); }
.swipe { align-self: center; font-size: 38px; color: #fff; background: var(--accent); padding: 22px 48px; border-radius: 999px; box-shadow: 0 10px 26px -10px rgba(30,70,50,.6); }
.swipe span { margin-left: 8px; }
/* 시작하기 */
.start { display: flex; flex-direction: column; gap: 22px; }
.qr-card { display: flex; align-items: center; gap: 40px; padding: 30px 40px; background: #fff; border-radius: 30px; box-shadow: 0 8px 26px -12px rgba(60,40,20,.3); }
.qr { width: 250px; flex: none; } .qr svg { display: block; width: 100%; height: auto; }
.qr-cap { margin: 0; font-size: 34px; color: var(--soft); }
.url { margin: 12px 0 0; font-size: 38px; line-height: 1.3; color: var(--accent); }
.plat .card { padding: 26px 30px; }
.plat .n { background: var(--accent-soft); font-size: 38px; }
.plat h3 { font-size: 42px; } .plat p { font-size: 33px; }
/* 테마 */
.themes { display: flex; flex-direction: column; gap: 22px; }
.themes figure { margin: 0; position: relative; height: 262px; border-radius: 30px; overflow: hidden; box-shadow: 0 10px 30px -12px rgba(50,40,20,.35); }
.themes img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: 50% 0; }
.themes figcaption { position: absolute; right: 22px; bottom: 20px; font-size: 38px; color: var(--accent); background: rgba(255,255,255,.92); padding: 8px 26px; border-radius: 999px; }
/* 마지막 */
.bless { margin: 0; text-align: center; font-size: 42px; color: var(--accent); }
.end .phone img { height: 640px; object-fit: cover; object-position: 50% 100%; }
'''

html = f'<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8">{FONT_LINKS}<style>{CSS}</style></head><body>{"".join(S)}</body></html>'
assert len(S) == N, f'카드 수 {len(S)}가 N={N}과 다르다'
(WORK / 'ig.html').write_text(html, encoding='utf-8')
print('인스타 카드 HTML: ig.html,', len(S), '장')
