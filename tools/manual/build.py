# 사용 안내서(A4, 휴대폰 크기)의 HTML을 만든다. PDF로 찍는 것은 make.cjs가 한다.
# 쓰는 법: python3 build.py 작업폴더   (make.cjs가 부른다)
# 작업폴더에는 make.cjs가 만든 info.json, shots/(스크린샷과 rects.json), cover-icon.png가 있어야 한다.
# 안내서의 글은 아래 BODY에 있다. 앱의 동작이 바뀌면 여기를 함께 고친다.
import io, json, pathlib, sys

import segno

WORK = pathlib.Path(sys.argv[1]).resolve()
INFO = json.loads((WORK / 'info.json').read_text(encoding='utf-8'))
R = json.loads((WORK / 'shots' / 'rects.json').read_text(encoding='utf-8'))
VERSION = INFO['version']                      # js/config.js의 APP.version
YEAR, MONTH = VERSION.split('-')[:2]
URL = INFO['url']
FONTS = pathlib.Path(INFO['fonts'])            # node_modules/@fontsource


def qr_svg(url):
    """주소의 QR 코드(SVG). 오류 정정 Q, 모듈 4px, 여백 없음, 앱의 초록색. 크기는 viewBox로만 적어 CSS의 너비를 따르게 한다."""
    b = io.BytesIO()
    segno.make(url, error='q', micro=False).save(b, kind='svg', scale=4, border=0, dark='#2e5e4e', xmldecl=False, omitsize=True)
    return b.getvalue().decode()


def shot(name, marks=(), cls=''):
    """스크린샷 한 장. marks는 (번호, 사각형) 목록이고 사각형은 화면 비율(%)."""
    boxes = []
    for m in marks:
        n, r = m[0], m[1]
        corner = m[2] if len(m) > 2 else ''
        if not r:
            continue
        boxes.append(
            f'<span class="mk {corner}" style="left:{r["x"] - 0.8:.2f}%;top:{r["y"] - 0.4:.2f}%;width:{r["w"] + 1.6:.2f}%;height:{r["h"] + 0.8:.2f}%">'
            f'<b>{n}</b></span>')
    return f'<figure class="shot {cls}"><img src="shots/{name}.png" alt="">{"".join(boxes)}</figure>'


def union(*rs):
    rs = [r for r in rs if r]
    l = min(r['x'] for r in rs); t = min(r['y'] for r in rs)
    rr = max(r['x'] + r['w'] for r in rs); b = max(r['y'] + r['h'] for r in rs)
    return {'x': l, 'y': t, 'w': rr - l, 'h': b - t}


T = R['todo']
todo_fig = shot('todo', [
    (1, T['doll']), (2, T['cross'], 'tr'), (3, T['settings']), (4, T['tabs'], 'tr'), (5, T['day']), (6, T['prog'], 'tr'),
    (7, T['carry'], 'tr'), (8, T['check']), (9, union(T['edit'], T['del'])), (10, T['hold']), (11, T['input'])], 'big')
C = R['cal']
cal_fig = shot('cal', [(1, C['nav']), (2, C['red']), (3, C['sum'])])
rem_fig = shot('remind', [(1, R['remind']['list']), (2, R['remind']['foot'])])
set_fig = shot('settings-top', [(1, R['settings']['theme']), (2, R['settings']['backup'])])
setb_fig = shot('settings-bottom', [(1, R['settingsBottom']['voc']), (2, R['settingsBottom']['ver'])])
say_fig = shot('verse', [(1, T['doll']), (2, T['lamb'], 'tr'), (3, T['cross'], 'tr')])   # 십자가를 누른 화면에 누를 수 있는 셋을 표시한다

qr = qr_svg(URL)

BODY = f'''
<section class="cover">
  <img class="cover-icon" src="cover-icon.png" alt="">
  <h1>예수님 인형 메모지</h1>
  <p class="motto">언제나 함께, 임마누엘</p>
  <p class="sub">사용 안내서</p>
  <p class="lead">할 일, 달력, 메모지를 한 창에 담은 작은 메모장이에요.<br>예수님 인형과 함께 오늘 할 일을 적고, 지난 일을 돌아보세요.</p>
  <div class="qr-box">
    <div class="qr">{qr}</div>
    <div><p class="qr-cap">휴대폰 카메라로 비추면 바로 열려요</p><p class="url">{URL.replace('https://', '')}</p></div>
  </div>
  <p class="ver">판 {VERSION} 기준 · {YEAR}년 {int(MONTH)}월</p>
</section>

<section class="toc">
  <h2>차례</h2>
  <ol>
    <li>처음 열기와 앱으로 두기</li><li>화면 둘러보기</li><li>할 일</li><li>지난 할 일 알림</li><li>달력</li>
    <li>메모지</li><li>인형 이야기</li><li>눌러 보는 한마디</li><li>테마</li><li>저장과 백업</li>
    <li>컴퓨터에서 쓰기</li><li>의견 보내기</li><li>자주 묻는 질문</li>
  </ol>
</section>

<section class="sec">
  <h2><i>1</i>처음 열기와 앱으로 두기</h2>
  <p>앞 장의 QR 코드를 비추거나 주소를 입력하면 바로 열려요. 가입이나 로그인은 없어요. 한 번 연 기기에서는 인터넷이 없어도 열리고 저장돼요.</p>
  <p>매일 쓰신다면 기기에 앱처럼 두세요. 아이콘을 누르면 주소창 없이 바로 열려요.</p>
  <div class="cards">
    <div class="card"><h3>아이폰 · 아이패드</h3><ol><li><b>사파리</b>로 주소를 열어요.</li><li>아래쪽(아이패드는 위쪽)의 <b>공유 버튼</b>(네모에 위쪽 화살표)을 눌러요.</li><li><b>홈 화면에 추가</b>를 고르고 <b>추가</b>를 눌러요.</li></ol></div>
    <div class="card"><h3>안드로이드</h3><ol><li><b>크롬</b>으로 주소를 열어요.</li><li>메모지 오른쪽 위 <b>설정</b>에서 <b>홈 화면에 추가</b>를 눌러요.</li><li>버튼이 없으면 크롬 메뉴(⋮)의 <b>홈 화면에 추가</b>를 써요.</li></ol></div>
    <div class="card"><h3>윈도우 · 맥</h3><ol><li><b>크롬</b>이나 <b>엣지</b>로 주소를 열어요.</li><li><b>설정</b>의 <b>이 컴퓨터에 설치</b>를 누르거나, 주소창 오른쪽의 설치 아이콘을 눌러요.</li><li>맥의 사파리라면 <b>파일</b> 메뉴의 <b>Dock에 추가</b>를 써요.</li></ol></div>
  </div>
  <p class="note">아이폰에서는 홈 화면에 둔 앱과 사파리가 내용을 따로 저장해요. 사파리에서 먼저 쓰셨다면 '10. 저장과 백업'의 방법으로 옮겨 주세요.</p>
</section>

<section class="sec fig-left">
  <h2><i>2</i>화면 둘러보기</h2>
  <div class="row">
    {todo_fig}
    <ol class="legend">
      <li><b>예수님 인형</b> 누르면 깡충 뛰고 한마디를 건네요. 톡톡톡 세 번 누르면 인형 이야기가 열려요. (7장)</li>
      <li><b>십자가</b> 누르면 말씀을 풀어 쓴 한마디가 떠요. 어린 양도 눌러 보세요. (8장)</li>
      <li><b>설정</b> 테마, 백업, 앱 설치, 의견 보내기가 있어요. 컴퓨터에서는 옆에 <b>고정</b> 버튼도 있어요.</li>
      <li><b>탭</b> 할 일 · 달력 · 메모지를 오가요.</li>
      <li><b>날짜 넘기기</b> ‹ › 로 하루씩, <b>오늘</b>로 바로 돌아와요.</li>
      <li><b>완료 막대</b> 마친 일 / 모든 일. 보류한 일은 괄호 안에 따로 세요.</li>
      <li><b>지난 할 일</b> 못 한 일이 남아 있으면 보여요.</li>
      <li><b>동그라미</b> 누르면 완료, 다시 누르면 되돌려요.</li>
      <li><b>연필 · ×</b> 고치기와 지우기예요.</li>
      <li><b>보류</b> 미뤄 둔 일이에요. 누르면 다시 할 일이 돼요.</li>
      <li><b>입력 칸</b> 적고 <b>추가</b>나 Enter를 눌러요.</li>
    </ol>
  </div>
</section>

<section class="sec">
  <h2><i>3</i>할 일</h2>
  <dl class="howto">
    <dt>적기</dt><dd>아래 칸에 쓰고 <b>추가</b>를 눌러요. 다른 날을 보고 있을 때 적으면 그날의 할 일이 돼요.</dd>
    <dt>마치기</dt><dd>동그라미나 글자를 누르면 줄이 그어지고, 잠시 뒤 목록 아래로 내려가요. 잘못 눌렀으면 한 번 더 누르면 제자리로 돌아와요.</dd>
    <dt>순서</dt><dd>줄을 꾹 누른 채 위아래로 끌어요. 컴퓨터에서는 마우스로 누른 채 끌어요. 마친 일과 보류한 일은 각자 아래에 모여 있어요.</dd>
    <dt>고치기</dt><dd>연필을 누르고 고친 뒤 Enter를 눌러요.</dd>
    <dt>지우기</dt><dd>×를 누르면 지워지고, 아래에 잠깐 뜨는 <b>되돌리기</b>로 되살릴 수 있어요.</dd>
    <dt>다른 날</dt><dd>‹ › 로 하루씩 넘기거나 달력에서 날을 골라요. <b>오늘</b>을 누르면 오늘로 돌아와요.</dd>
  </dl>
  <p>그날 할 일을 모두 마치면 인형이 깡충 뛰며 하트를 띄우고, <b>할 일을 모두 마쳤어요</b> 하고 말해 줘요.</p>
</section>

<section class="sec fig-right">
  <h2><i>4</i>지난 할 일 알림</h2>
  <div class="row">
    <div class="text">
      <p>날짜가 지났는데 마치지 못한 일이 있으면, 다음 날 처음 열 때 한 장으로 모아 보여 줘요. 30일 전 것까지 살펴요.</p>
      <ol class="legend">
        <li>일마다 하나를 골라요.<br><b>동그라미</b> 했어요(완료) · <b>오늘로</b> 오늘 목록으로 옮겨요 · <b>보류</b> 미뤄 두고 알림에서 빼요.</li>
        <li><b>모두 오늘로</b>는 한꺼번에 옮기고, <b>나중에 볼게요</b>는 그냥 닫아요.</li>
      </ol>
      <p class="note">닫으면 그날은 다시 뜨지 않아요. 할 일 탭의 <b>지난 할 일 ○개 살펴보기</b>나 설정의 <b>지난 할 일 보기</b>를 누르면 언제든 다시 열려요. 스스로 뜨지 않게 하려면 설정의 <b>지난 할 일</b>에서 <b>꺼 두기</b>를 골라요.</p>
    </div>
    {rem_fig}
  </div>
</section>

<section class="sec fig-left">
  <h2><i>5</i>달력</h2>
  <div class="row">
    {cal_fig}
    <div class="text">
      <ol class="legend">
        <li>‹ › 로 달을 넘기고, <b>오늘</b>로 이번 달로 돌아와요.</li>
        <li>날을 누르면 골라져요. 같은 날을 빠르게 두 번 누르면 그날의 할 일로 가요.</li>
        <li>아래에 고른 날의 공휴일·절기 이름과 남은 할 일이 보여요. <b>할 일 열기</b>로 그날의 할 일을 열어요.</li>
      </ol>
      <ul class="keys">
        <li><span class="k red">25</span> 빨간 숫자는 일요일과 공휴일이에요. 설날·추석 연휴, 대체공휴일, 선거일도 빨갛게 나와요.</li>
        <li><span class="k blue">26</span> 파란 숫자는 토요일이에요.</li>
        <li><span class="k">★</span> 금색 별은 교회 절기예요. 사순절 시작, 종려주일, 성금요일, 부활절, 성령강림절, 대림절 시작, 성탄절.</li>
        <li><span class="k">•</span> 점은 할 일이 있는 날, 속이 빈 동그라미는 할 일을 모두 마친 날이에요.</li>
      </ul>
      <p class="note">정월대보름과 단오는 날을 누르면 이름만 보여요. 임시공휴일은 정해지는 대로 새 판에 넣어요.</p>
    </div>
  </div>
</section>

<section class="sec fig-right">
  <h2><i>6</i>메모지</h2>
  <div class="row">
    <div class="text">
      <p>한 장짜리 메모예요. 기도 제목, 장 볼 것, 전화번호처럼 날짜와 상관없이 적어 둘 것을 쓰세요.</p>
      <p>쓰는 대로 저장돼요. 아래에 <b>자동 저장됨</b>이 보이면 저장된 거예요. 따로 저장 버튼은 없어요.</p>
    </div>
    {shot('memo')}
  </div>
</section>

<section class="sec fig-left">
  <h2><i>7</i>인형 이야기</h2>
  <div class="row">
    {shot('story')}
    <div class="text">
      <p>이 메모지에는 <b>언제나 함께, 임마누엘</b>이라는 작은 이름이 붙어 있어요. 임마누엘은 ‘하나님께서 우리와 함께 계신다’는 뜻이에요.</p>
      <p>위쪽 그림의 예수님 인형을 <b>톡톡톡, 연달아 세 번</b> 눌러 보세요. 인형이 건네는 이야기 카드가 열려요. <b>설정</b>의 <b>예수님 인형 이야기 → 이야기 보기</b>로도 열 수 있어요.</p>
      <p>카드에는 임마누엘의 뜻과 인형의 인사, 이 인형과 메모지를 만든 마음이 적혀 있어요. <b>닫기</b>를 누르면 하던 자리로 돌아와요.</p>
      <p class="note">이야기 카드는 스스로 뜨지 않아요. 보고 싶을 때 열어 보세요.</p>
    </div>
  </div>
</section>

<section class="sec fig-right">
  <h2><i>8</i>눌러 보는 한마디</h2>
  <div class="row">
    <div class="text">
      <p>위쪽 그림의 셋을 눌러 보세요. 한마디가 잠시 떴다가 사라지고, 다시 누르면 다음 한마디가 나와요.</p>
      <ol class="legend">
        <li><b>예수님 인형</b> <b>언제나 함께, 임마누엘</b>로 시작해 함께하심, 담대함, 평안의 한마디를 건네요. 부활절과 성탄절에는 그날의 한마디가 먼저 나와요.</li>
        <li><b>어린 양</b> 우리를 돌보시는 선한 목자의 한마디예요.</li>
        <li><b>십자가</b> 우리를 위해 십자가를 지신 주님의 대속과 사랑을 전하는 한마디예요.</li>
      </ol>
      <p>한마디는 성경 말씀을 쉬운 말로 풀어 쓴 것이에요. 끝에 <b>(요한복음 3:16에서)</b>처럼 장절이 적혀 있으니, 찾아서 성경으로도 읽어 보세요.</p>
    </div>
    {say_fig}
  </div>
</section>

<section class="sec">
  <h2><i>9</i>테마</h2>
  <p><b>설정 → 테마</b>에서 고를 수 있어요. 처음에는 계절을 따라 골라져요. 1~2월은 눈 오는 날, 12월은 성탄, 그 밖의 달은 풀밭이에요. 한 번 고르면 그대로 남아요. 언덕 위의 십자가도 테마를 따라서, 눈 오는 날에는 눈이 쌓이고 성탄에는 별 옆의 나무 장식으로 걸려 있어요.</p>
  <div class="themes">
    <figure><img src="shots/theme-meadow.png" alt=""><figcaption>풀밭</figcaption></figure>
    <figure><img src="shots/theme-snow.png" alt=""><figcaption>눈 오는 날</figcaption></figure>
    <figure><img src="shots/theme-xmas.png" alt=""><figcaption>성탄</figcaption></figure>
  </div>
</section>

<section class="sec fig-right">
  <h2><i>10</i>저장과 백업</h2>
  <div class="row">
    <div class="text">
      <p>적은 내용은 <b>지금 쓰는 기기의 브라우저 안에만</b> 저장돼요. 서버로 보내지 않아서, 다른 사람은 볼 수 없고 다른 기기와 자동으로 맞춰지지도 않아요.</p>
      <ol class="legend">
        <li><b>테마</b>를 바꾸는 곳이에요.</li>
        <li><b>백업 저장</b>은 지금 내용을 파일 하나로 만들어요. 휴대폰에서는 공유 창이 떠서 메일이나 메시지, 파일 앱으로 보낼 수 있어요. <b>백업 불러오기</b>로 그 파일을 고르면 지금 내용과 합쳐져요.</li>
      </ol>
      <h3>새 기기로 옮길 때</h3>
      <p>쓰던 기기에서 <b>백업 저장</b> → 파일을 새 기기로 보내기 → 새 기기에서 <b>백업 불러오기</b>.</p>
      <h3>아이폰이라면</h3>
      <p>사파리는 일주일 넘게 열지 않은 사이트의 내용을 지울 수 있어요. 홈 화면에 추가해 두면 지워지지 않아요. 브라우저의 방문 기록과 데이터를 지우면 메모지 내용도 함께 지워지니, 가끔 백업을 저장해 두세요.</p>
    </div>
    {set_fig}
  </div>
</section>

<section class="sec">
  <h2><i>11</i>컴퓨터에서 쓰기</h2>
  <h3>작은 창으로 띄워 두기(고정)</h3>
  <p>윈도우와 맥의 크롬이나 엣지에서는 위쪽에 <b>고정</b> 버튼이 있어요. 누르면 메모지가 작은 창으로 떠서 다른 창 위에 머물러요. 일하면서 할 일을 곁에 두기 좋아요. 작은 창을 닫으면 원래 자리로 돌아와요.</p>
  <h3>단축키</h3>
  <table class="shortcuts">
    <tr><td><kbd>Enter</kbd></td><td>할 일 추가</td></tr>
    <tr><td><kbd>←</kbd> <kbd>→</kbd></td><td>하루 앞뒤로(달력에서는 <kbd>↑</kbd> <kbd>↓</kbd>로 한 주)</td></tr>
    <tr><td><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd></td><td>할 일 · 달력 · 메모지 탭</td></tr>
    <tr><td><kbd>T</kbd></td><td>오늘로</td></tr>
    <tr><td><kbd>N</kbd></td><td>할 일 입력 칸으로</td></tr>
    <tr><td><kbd>Esc</kbd></td><td>열린 창 닫기</td></tr>
  </table>
  <p class="note">글을 쓰는 중에는 단축키가 듣지 않아요.</p>
</section>

<section class="sec fig-left">
  <h2><i>12</i>의견 보내기</h2>
  <div class="row">
    {setb_fig}
    <div class="text">
      <p>불편한 점이나 바라는 점이 있으면 <b>설정</b> 맨 아래의 <b>의견 보내기</b>로 알려 주세요.</p>
      <ol class="legend">
        <li>종류(불편해요 · 바라는 점 · 좋아요)를 고르고 내용을 적어 <b>보내기</b>를 눌러요. 연락처는 적지 않아도 돼요. <b>기기·판 정보 함께 보내기</b>를 켜 두면 어떤 기기와 브라우저에서 생긴 일인지 함께 가서 고치기 쉬워요. 적어 둔 할 일과 메모는 보내지 않아요.</li>
        <li><b>판 번호</b>예요. 새 판이 나오면 바뀌어요. 문제를 알릴 때 함께 적어 주시면 좋아요.</li>
      </ol>
      <p class="note">인터넷이 없을 때 보낸 의견은 기기에 모아 두었다가 연결되면 보내요.</p>
    </div>
  </div>
</section>

<section class="sec faq">
  <h2><i>13</i>자주 묻는 질문</h2>
  <dl>
    <dt>다른 기기에서 열었더니 내용이 없어요.</dt>
    <dd>기기와 브라우저마다 따로 저장해요. '10. 저장과 백업'의 방법으로 옮겨 주세요. 아이폰은 사파리와 홈 화면 앱도 따로예요.</dd>
    <dt>새 기능이 생겼다던데 그대로예요.</dt>
    <dd>새 판은 앱을 다음에 열 때 받아요. <b>새 판이 준비됐어요</b> 알림이 뜨면 <b>새로 고침</b>을 눌러 주세요. 적어 둔 내용은 그대로 남아요.</dd>
    <dt>인터넷이 없어도 되나요?</dt>
    <dd>네. 한 번 열었던 기기라면 인터넷 없이도 열리고, 쓴 내용도 저장돼요.</dd>
    <dt>컴퓨터에 설치한 앱이 열리지 않아요.</dt>
    <dd>앱을 지우고 다시 설치해 주세요. 크롬이라면 주소창에 <code>chrome://apps</code>를 입력하고 앱을 오른쪽 클릭 → <b>Chrome에서 삭제</b>. 이때 <b>데이터도 삭제</b> 칸은 꼭 비워 두세요. 그다음 주소를 열어 다시 설치하면 돼요. 불안하시면 먼저 백업을 저장해 두세요.</dd>
    <dt>공휴일이 이상하게 나와요.</dt>
    <dd>임시공휴일처럼 새로 정해진 날은 새 판에 넣어요. 빠진 날이 있으면 의견 보내기로 알려 주세요.</dd>
  </dl>
  <p class="end">오늘도 주님 안에서 평안한 하루 보내세요.</p>
</section>
'''

FONT_LINKS = ''.join(f'<link rel="stylesheet" href="{(FONTS / f / "index.css").as_uri()}">' for f in ('jua', 'gowun-dodum'))

BASE_CSS = '''
:root { --ink:#3B2F27; --soft:#7A6A5C; --line:#E6DCCB; --paper:#FFFDF7; --accent:#2E6B53; --accent-soft:#E3EFE6; --red:#C8443A; --blue:#2F66A8; --gold:#D9A12B; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: "Gowun Dodum", "Noto Sans CJK KR", sans-serif; color: var(--ink); word-break: keep-all; line-height: 1.6; }
h1, h2, h3, .sub, figcaption, .legend li::before, .mk b, i, kbd { font-family: "Jua", "Noto Sans CJK KR", sans-serif; font-weight: 400; }
h2 { color: var(--accent); margin: 0 0 .5em; display: flex; align-items: center; gap: .4em; }
h2 i { font-style: normal; display: inline-grid; place-items: center; min-width: 1.5em; height: 1.5em; padding: 0 .3em; border-radius: .75em; background: var(--accent); color: #fff; font-size: .75em; }
h3 { margin: .9em 0 .2em; color: var(--ink); break-after: avoid; }
.shortcuts, .cards, .themes { break-inside: avoid; }
p { margin: .35em 0; }
b { font-weight: 700; }
.note { color: var(--soft); background: #F6F1E6; border-radius: 8px; padding: .45em .7em; }
.sec { break-inside: auto; }
.shot { position: relative; margin: 0; flex: none; }
.shot img { display: block; width: 100%; border-radius: 10px; box-shadow: 0 2px 10px rgba(60,40,20,.18); }
.mk { position: absolute; border: 2px solid var(--red); border-radius: 7px; }
.mk b { position: absolute; left: -.85em; top: -.85em; display: grid; place-items: center; width: 1.7em; height: 1.7em; border-radius: 50%; background: var(--red); color: #fff; font-weight: 400; font-size: .78em; box-shadow: 0 0 0 2px #fff; }
.mk.tr b { left: auto; right: -.85em; }
.legend { counter-reset: n; list-style: none; padding: 0; margin: .4em 0; }
.legend li { counter-increment: n; position: relative; padding-left: 1.9em; margin: .38em 0; }
.legend li::before { content: counter(n); position: absolute; left: 0; top: .12em; display: grid; place-items: center; width: 1.4em; height: 1.4em; border-radius: 50%; background: var(--red); color: #fff; font-size: .82em; }
.legend li b:first-child { color: var(--ink); margin-right: .25em; }
.cards .card { border: 1.5px solid var(--line); border-radius: 12px; padding: .6em .9em; background: var(--paper); }
.cards h3 { margin: 0 0 .2em; color: var(--accent); }
.cards ol { margin: 0; padding-left: 1.2em; }
.howto { display: grid; grid-template-columns: max-content 1fr; gap: .35em 1em; margin: .5em 0; }
.howto dt { font-family: "Jua", sans-serif; color: var(--accent); }
.howto dd { margin: 0; }
.keys { list-style: none; padding: 0; margin: .5em 0; }
.keys li { display: flex; gap: .6em; align-items: baseline; margin: .3em 0; }
.k { flex: none; display: inline-grid; place-items: center; width: 1.9em; height: 1.6em; border-radius: 6px; background: var(--paper); border: 1.2px solid var(--line); font-family: "Jua", sans-serif; color: var(--gold); }
.k.red { color: var(--red); } .k.blue { color: var(--blue); }
.themes { display: grid; gap: .6em; }
.themes figure { margin: 0; }
.themes img { display: block; width: 100%; border-radius: 10px; box-shadow: 0 2px 10px rgba(60,40,20,.18); }
.themes figcaption { text-align: center; margin-top: .2em; color: var(--accent); }
.shortcuts { border-collapse: collapse; margin: .4em 0; }
.shortcuts td { padding: .3em .8em .3em 0; border-bottom: 1px solid var(--line); }
kbd { display: inline-block; min-width: 1.6em; padding: .02em .4em; border: 1.2px solid var(--line); border-bottom-width: 2.5px; border-radius: 6px; background: #fff; text-align: center; font-size: .9em; }
code { font-family: monospace; background: #F6F1E6; padding: 0 .3em; border-radius: 4px; }
.faq dt { font-family: "Jua", sans-serif; color: var(--accent); margin-top: .8em; }
.faq dd { margin: .15em 0 0; }
.end { margin-top: 1.6em; text-align: center; color: var(--accent); font-family: "Jua", sans-serif; }
.cover { text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: center; background: linear-gradient(#DDEFF7, #F4FAF2 60%, var(--paper)); }
.cover h1 { color: var(--ink); margin: .4em 0 0; }
.cover .motto { font-family: "Jua", "Noto Sans CJK KR", sans-serif; color: var(--accent); margin: .25em 0 0; }
.cover .sub { color: var(--soft); margin: .5em 0 .8em; }
.cover .lead { color: var(--soft); }
.qr-box { display: flex; align-items: center; gap: 1em; margin-top: 1.4em; padding: .8em 1em; border-radius: 14px; background: #fff; box-shadow: 0 2px 10px rgba(60,40,20,.12); text-align: left; }
.qr svg { display: block; width: 100%; height: auto; }
.qr-cap { margin: 0; color: var(--soft); }
.url { margin: .2em 0 0; font-family: "Jua", sans-serif; color: var(--accent); word-break: break-all; }
.cover .ver { margin-top: 1.6em; color: var(--soft); }
.toc ol { padding-left: 1.4em; }
.toc li { margin: .25em 0; }
'''

A4_CSS = '''
@page { size: A4; margin: 16mm 16mm 18mm; }
@page :first { margin: 0; }
body { font-size: 10.5pt; }
h1 { font-size: 30pt; } .cover .motto { font-size: 17pt; } .cover .sub { font-size: 13pt; } h2 { font-size: 17pt; } h3 { font-size: 12pt; }
.cover { height: 297mm; padding: 20mm; break-after: page; }
.cover-icon { width: 62mm; border-radius: 14mm; box-shadow: 0 6px 24px rgba(60,40,20,.2); }
.cover .lead { font-size: 12pt; }
.qr { width: 30mm; }
.toc { margin-bottom: 8mm; padding: 4mm 6mm; border-radius: 10px; background: #F6F1E6; } .toc h2 { font-size: 15pt; margin: 0 0 1mm; } .toc ol { font-size: 11pt; columns: 3; column-gap: 8mm; margin: 0; }
.sec { margin: 0 0 8mm; }
.sec h2 { break-after: avoid; }
.row { display: flex; gap: 8mm; align-items: flex-start; }
.row .text { flex: 1; }
.row > .legend { flex: 1; margin-top: 0; }
.shot { width: 50mm; break-inside: avoid; }
.shot.big { width: 70mm; }
.cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; margin: 4mm 0; }
.themes { grid-template-columns: repeat(3, 1fr); }
.fig-left, .fig-right { break-inside: avoid; }
.faq { break-inside: avoid; }
'''

PHONE_CSS = '''
@page { size: 108mm 234mm; margin: 9mm 7mm 10mm; }
@page :first { margin: 0; }
body { font-size: 11pt; }
h1 { font-size: 24pt; } .cover .motto { font-size: 15pt; } .cover .sub { font-size: 12pt; } h2 { font-size: 16pt; } h3 { font-size: 12pt; }
.cover { height: 234mm; padding: 10mm 8mm; break-after: page; }
.cover-icon { width: 46mm; border-radius: 11mm; box-shadow: 0 5px 18px rgba(60,40,20,.2); }
.qr-box { flex-direction: column; text-align: center; }
.qr { width: 34mm; }
.toc { break-after: page; } .toc ol { font-size: 12.5pt; }
.sec { break-before: page; }
.toc + .sec { break-before: auto; }
.row { display: flex; flex-direction: column; gap: 4mm; }
.fig-right .row { flex-direction: column-reverse; }
.shot { width: 54mm; align-self: center; break-inside: avoid; }
.shot.big { width: 68mm; }
.cards { display: grid; gap: 3mm; margin: 3mm 0; }
.themes { grid-template-columns: 1fr; }
.themes img { width: 62mm; margin: 0 auto; }
.legend li { break-inside: avoid; }
'''


def page(css):
    return f'<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>예수님 인형 메모지 사용 안내서</title>{FONT_LINKS}<style>{BASE_CSS}{css}</style></head><body>{BODY}</body></html>'


(WORK / 'manual-a4.html').write_text(page(A4_CSS), encoding='utf-8')
(WORK / 'manual-phone.html').write_text(page(PHONE_CSS), encoding='utf-8')
print('안내서 HTML: manual-a4.html, manual-phone.html')
