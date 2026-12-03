# 점검 스크립트

고친 뒤 기기마다 앱이 바르게 도는지 보는 스크립트다. 사이트에는 쓰이지 않는다(GitHub Pages에는 함께 올라가지만 앱이 이 파일들을 부르지 않는다).
진짜 기기가 아니라 브라우저 엔진으로 흉내 낸 것이다. 실제 기기에서만 알 수 있는 것은 맨 아래에 적었다.

| 파일 | 보는 것 | 필요한 것 |
| --- | --- | --- |
| `serve.cjs` | 저장소를 배포 주소와 같은 경로(`/jesus-doll-memo/`)로 내어 준다. 다른 스크립트가 쓴다 | Node 18 이상 |
| `platforms-chrome.cjs` | 크롬 엔진으로 윈도우, 맥, 맥 사파리, 안드로이드, 아이폰, 아이패드(세로·가로), 낮은 창 8가지를 흉내 낸다. 받는 매니페스트, 아이콘 파일, 설치 가능 여부, 태블릿 배율, 추가·완료·새로 고침·메모·달력·설정, 위쪽 그림의 십자가(테마마다 보이는지, 가려지지 않는지, 누르면 말씀이 뜨는지), 키보드, 인터넷 없이 열기 | Node, `playwright` 패키지, 크롬 |
| `platforms-webkit.py` | 사파리 엔진(WebKitGTK)으로 아이폰 사파리, 아이폰 SE, 눕힌 아이폰, 맥 사파리, 아이패드 크기의 배율 5가지. 기본 흐름(적기·완료·새로 고침·메모·서비스 워커) 뒤에 완료한 줄이 떠올라 내려가는 움직임, 고치기, 지우고 되돌리기, 달력의 모든 날이 눌리는지, 테마가 남는지, 같은 저장소를 쓰는 창 둘이 서로의 내용을 덮어쓰지 않는지를 본다 | 우분투의 WebKitGTK, 가상 화면(xvfb) |
| `voc-diag-chrome.cjs` | 의견 보내기와 진단 정보 창. `js/config.js`에 적힌 폼 주소와 칸 번호가 앱이 받는 모양인지 본다. 진짜 폼으로는 보내지 않고, 가짜 폼 주소로 바꿔 내어 준 뒤 그 주소로 가는 요청을 가로채 보낸 칸과 값을 본다. 폼을 비우면 의견 칸이 사라지는 것, 인터넷이 없을 때 모아 두기와 돌아오면 보내기 | Node, `playwright`, 크롬 |
| `order-chrome.cjs` | 할 일 목록의 순서. 완료한 일이 잠시 뒤 아래로 내려가고 보류가 그 위에 모이는지, 완료를 풀면 원래 자리로 돌아오는지, 마우스로 끌기·손가락으로 꾹 눌러 끌기(크롬 개발자 도구의 터치 이벤트)·Alt+↑↓, 묶음 밖으로 끌리지 않는지, 끌었다 놓아도 완료로 바뀌지 않는지, 그냥 밀면 끌지 않는지, Esc로 그만두기, 새로 고친 뒤에도 순서가 남는지, 순서 값이 같은 예전 항목, 다른 기기의 고치기와 합치기, `FEATURES.doneLast`·`reorder`를 껐을 때. 완료한 줄이 내려가는 모습도 본다: 움직임을 멈춰 놓고 가운데 장면에서 줄이 떠올라 옛 자리와 새 자리 사이에 있는지, 내려앉은 뒤 표시가 남지 않는지, 움직이는 동안의 누르기가 아무것도 바꾸지 않는지, 긴 목록에서는 아래 가장자리로 빠져나가는지, '움직임 줄이기'를 켠 기기. 끄는 모습과 내려가는 모습(테마 세 가지)을 찍는다 | Node, `playwright`, 크롬 |
| `devices-chrome.cjs` | 기기 모사. Playwright에 들어 있는 기기 목록(화면 크기, 배율, 터치, 브라우저 이름표)으로 25가지를 흉내 낸다: 윈도우 크롬·엣지, 맥 크롬·사파리, 파이어폭스(이름표만), 아이폰 SE·13 미니·15·16·16 프로 맥스·눕힌 16, 아이패드 미니·11세대·프로 11(세로·가로), 갤럭시 S24·A55·Z 플립 7(겉화면 포함)·Z 폴드 7(겉화면·펼침)·탭 S9(세로·가로), 픽셀 9. 기기마다 같은 흐름을 돌린다: 적기 → 완료(아래로 내려감) → 고치기 → 지우고 되돌리기 → 달력에서 날을 골라 적기 → 메모 → 테마 → 다시 열기. 터치 기기는 손가락 누르기로 누른다 | Node, `playwright`, 크롬 |
| `story-chrome.cjs` | 인형 이야기. 인형을 한 번 누르면 뛰고 잠시 뒤 '언제나 함께, 임마누엘'이 뜨는지, 다시 누를 때마다 다른 한마디가 나오는지, 연달아 세 번 누르면 이야기 카드가 열리는지(설정 창에서도), 닫기와 Esc와 포커스, 어린 양과 십자가의 한마디, 부활절과 성탄절의 한마디(시계를 그날로 맞춘다), 모두 마쳤을 때와 빈 화면의 글귀, 카드가 좁고 낮은 화면과 태블릿에 들어오는지, '키링 보러 가기'가 주소를 적었을 때만 보이는지, `FEATURES.story`를 껐을 때, 앱의 파일에 사람 이름이 없는지. `AXE`를 주면 카드의 접근성도 본다 | Node, `playwright`, 크롬 |
| `robust-chrome.cjs` | 험하게 쓸 때. 창 두 개에서 번갈아 적어도 서로 덮어쓰지 않는지(할 일, 메모, 지운 줄, 알림을 놓친 경우), 깨진 저장 내용, 백업이 아닌 파일과 모양이 틀린 백업, HTML처럼 생긴 글·이모지·긴 글·빈 글, 고치다가 비우기, 5만 자 메모, 좁고 낮은 화면 4가지(320×568, 280×653, 667×375, 568×320)에서 탭·달력의 모든 날·설정 창·알림 장이 눌리는 자리에 있는지, 켜 둔 채 자정이 지나는 것(해 넘김), 빠른 연타, 저장소가 막힌 브라우저, 1,000일 치(8,000개)가 쌓였을 때의 여는 시간과 합치는 시간. `AXE` 환경 변수에 axe-core의 `axe.min.js` 경로를 주면 접근성도 본다(테마 세 가지 × 할 일·알림 장·달력·메모지·설정 창) | Node, `playwright`, 크롬, (접근성은 `axe-core`) |
| `limits-chrome.cjs` | 넘칠 때. 할 일 40개(200자짜리 포함)를 적어도 메모지 밖으로 넘치지 않고 목록만 안에서 굴러가는지(고정 창 크기, 휴대폰, 낮은 창), 지난 할 일이 40개일 때의 알림 장, 하루치가 가득 차면(`LIMITS.itemsPerDay`) 더 적히지 않고 알림 띠가 뜨며 적던 글이 남는지, 그 수를 넘은 날을 다시 열어도 잘려 나가지 않는지(`itemsPerDayStored`), 오늘이 가득 찼을 때의 '오늘로'와 '모두 오늘로', 브라우저 저장소가 가득 차 저장하지 못할 때 할 일 탭에서도 알리는지 | Node, `playwright`, 크롬 |
| `pin-shape-chrome.cjs` | 고정했을 때의 창. Claude 아티팩트판에 가짜 Claude 데스크톱 창(설명서의 규칙을 따르는 `claude.use('desktop')`)을 붙여, 고정하면 윤곽 창 옵션을 한 번만 보내는지, 창이 다시 만들어진 뒤 바탕 없이 그리는지(바탕 없이 찍은 스크린샷에서 둥근 사각형 밖은 모두 비고 안은 모두 차 있는지, 테마 세 가지·설정 창·알림·배율 2), 끄는 자리와 누르는 자리(크롬의 계산을 흉내), 창 내리기, 창 닫기(닫기를 청하고, 닫히지 않으면 잠시 뒤 창을 내리는지), 풀기, 권한 거절, 예전 Claude 앱, 새 판 뒤의 상태. 사이트판의 떠 있는 창을 메모지가 가득 채우는지도 본다 | Node, `playwright`, 크롬 |
| `pin-shape-electron.sh`, `pin-shape-electron/` | 진짜 창으로 보는 윤곽. Electron으로 가짜 Claude 앱을 띄워 페이지가 보낸 옵션 그대로 틀 없는 투명한 창을 만들고, 진짜 마우스(xdotool)로 고정 버튼을 누르고 위쪽 그림을 끌고 인형·십자가·탭·설정을 누른다. 창 닫기 버튼이 부른 닫기가 틀 없는 창에 닿는지도 본다. 화면 전체를 찍어 둔다 | 리눅스, `electron`, xvfb, openbox, picom, xdotool, imagemagick |
| `remind-setting-chrome.cjs` | 설정 창의 '지난 할 일'. 켜 두기·꺼 두기가 저장되고 다음 날 처음 열 때 스스로 뜨는지 안 뜨는지, '지난 할 일 보기'가 설정 창을 닫고 할 일 탭에서 알림 장을 여는지, 남은 것이 없으면 알림 띠로 알리는지, 이 항목이 없는 예전 설정을 켜 두기로 읽는지, `FEATURES.reminder`를 끄면 설정 창에서 사라지는지. 설정 창을 테마 세 가지와 휴대폰·낮은 창에서 찍는다 | Node, `playwright`, 크롬 |
| `holidays.mjs` | 한국의 공휴일·명절 계산. 2025~2027년 정부 발표(월력요항)와 2028~2030년 규칙으로 계산한 쉬는 날, 음력 표를 한국천문연구원 자료와 맞춰 본다. 브라우저가 필요 없다 | Node |
| `upgrade-chrome.cjs` | 예전 커밋을 쓰던 브라우저가 지금 폴더의 새 판으로 올라오는지, 적어 둔 내용이 남는지 | Node, `playwright`, 크롬, git |
| `icon-sheet.py` | `icons/`의 PNG를 기기마다 잘리고 줄어드는 모양으로 그린 한 장 | Python, Pillow |

## 돌리는 법

저장소 맨 위 폴더에서 실행한다. 하나라도 어긋나면 끝 코드가 1이고, 어긋난 항목을 적어 준다.

```
npm install --no-save playwright            # 처음 한 번. 크롬은 CHROME 환경 변수로 경로를 준다(기본 /usr/bin/google-chrome)
node tests/platforms-chrome.cjs /tmp/jdm-platforms          # 8가지 모두
node tests/platforms-chrome.cjs /tmp/jdm-platforms ipad,mac  # 몇 가지만
node tests/voc-diag-chrome.cjs /tmp/jdm-voc                 # 의견 보내기와 진단 정보
node tests/remind-setting-chrome.cjs /tmp/jdm-remind        # 지난 할 일 알림과 설정 창의 '지난 할 일'
node tests/order-chrome.cjs /tmp/jdm-order                  # 할 일의 순서: 완료 아래로(내려가는 모습), 끌기, Alt+↑↓
node tests/limits-chrome.cjs /tmp/jdm-limits                # 넘칠 때: 긴 목록, 하루치 제한, 저장 실패 알림
node tests/story-chrome.cjs /tmp/jdm-story                  # 인형 이야기: 한마디, 이야기 카드, 절기의 한마디, 글귀
node tests/devices-chrome.cjs /tmp/jdm-devices              # 기기 25가지에서 같은 사용 흐름. 뒤에 이름을 주면 그 기기만(예: 아이폰)
npm install --no-save axe-core                              # 접근성까지 볼 때, 처음 한 번
AXE=node_modules/axe-core/axe.min.js node tests/robust-chrome.cjs /tmp/jdm-robust   # 험하게 쓸 때: 창 두 개, 깨진 내용, 좁은 화면, 자정, 접근성
node tests/pin-shape-chrome.cjs /tmp/jdm-pin-shape          # 고정했을 때의 창: 윤곽만 보이는 창, 떠 있는 창
node tests/holidays.mjs                                       # 공휴일·명절(KR_DAYS, LUNAR_MONTHS)을 고쳤을 때
node tests/upgrade-chrome.cjs origin/main                    # sw.js나 저장되는 데이터의 모양을 바꿨을 때
python3 tests/icon-sheet.py /tmp/jdm-icon-sheet.png          # 아이콘을 바꿨을 때
node tools/make-single.mjs artifact /tmp/a.html              # 한 파일로 묶이는지
```

사파리 엔진 점검(우분투 24.04):

```
sudo apt-get install gir1.2-webkit2-4.1 python3-gi python3-gi-cairo xvfb
node tests/serve.cjs 8125 &
xvfb-run -a /usr/bin/python3 tests/platforms-webkit.py /tmp/jdm-webkit 8125
```

`python3-gi`는 우분투 기본 파이썬(24.04는 3.12)용으로 깔린다. `/usr/bin/python3`이 다른 판(예: 3.13)이면 `import gi`가 실패하니 `/usr/bin/python3.12`로 실행한다.

결과 폴더에 환경마다 스크린샷과 `report.json`이 생긴다. 화면을 바꿨으면 스크린샷을 눈으로 본다.

## 윤곽만 보이는 창

설치한 Claude 앱에서 고정하면 창이 틀도 바탕도 없는 투명한 창이 된다(README.md의 '고정했을 때의 창'). 위쪽 그림(`.scene`), 고정 버튼 둘레, `js/pin.js`, `css/app.css`의 '윤곽만 보이는 창'을 고쳤으면 두 점검을 모두 돌린다.

```
node tests/pin-shape-chrome.cjs /tmp/jdm-pin-shape          # 가짜 Claude 창. 어디서나 돈다

sudo apt-get install xvfb openbox picom xdotool imagemagick  # 진짜 창(리눅스). 처음 한 번
npm install --no-save electron                                # 실행 파일이 받아지지 않았으면 node node_modules/electron/install.js
sh tests/pin-shape-electron.sh /tmp/jdm-pin-electron         # ELECTRON=경로 로 실행 파일을 바꾼다
```

- 가짜 Claude 창은 Claude의 desktop 기능 설명서(런타임 계약 0.2.100)에 적힌 규칙으로 만들었다. 진짜 Claude 데스크톱 앱에서 돌린 것이 아니다.
- 끄는 자리는 크롬이 계산하는 방식을 흉내 내어 본다(`pin-shape-chrome.cjs`의 `dragMap`). 진짜 창에서의 끌기와 누르기는 Electron 점검이 본다. 손 그림이 인형 자리를 다시 끄는 자리로 만들던 문제는 Electron 점검이 찾았고, 지금은 두 점검이 모두 잡는다.
- Electron 점검은 리눅스의 가상 화면에서 돈다. 윈도우와 맥이 투명한 창을 그리는 것까지는 확인하지 못한다.
- 크롬이 떠 있는 작은 창을 청한 크기(안쪽 384×676)로 열고 제목 표시줄을 그리는 것은 2026년 12월 3일에 가상 화면의 진짜 크롬 창으로 한 번 확인했다. 점검에는 넣지 않았다(화면 없는 크롬은 작은 창의 크기를 제멋대로 줄인다).
- 직접 볼 것(윈도우와 맥의 Claude 데스크톱 앱): 고정했을 때 둥근 모서리 바깥이 검거나 회색으로 칠해지지 않고 뒤의 화면이 보이는지, 다른 창을 눌러도 메모지가 위에 남고 제목 표시줄이 다시 나타나지 않는지, 위쪽 그림을 끌면 창이 움직이는지, 인형·십자가·버튼이 눌리는지, 닫기(×)를 누르면 창이 닫히는지(닫히지 않고 내려가기만 하면 Claude 앱이 페이지의 닫기를 받아 주지 않는 것이다), 맥에서 내리기(–)로 숨긴 창이 Dock 아이콘을 누르면 다시 나오는지.

## 흉내 내는 방법과 한계

- 크롬 점검은 화면 크기, 터치, 브라우저 이름(`userAgent`, `userAgentData`, `navigator.platform`)만 바꾼다. 아이폰·아이패드·맥 사파리는 사파리처럼 `userAgentData`를 없앤다. 엔진은 크롬 그대로다.
- WebKitGTK는 터치를 흉내 내지 못한다. 그래서 사파리 엔진의 아이패드는 태블릿 배율(`--pad-zoom`)을 직접 넣어 배율이 바르게 그려지는지만 본다.
- 이 작업 환경처럼 인터넷이 막힌 곳에서는 웹 글꼴(Jua, Gowun Dodum)을 받지 못해 기본 글꼴로 보인다. 앱의 잘못이 아니다.
- 기기 모사(`devices-chrome.cjs`)의 엔진은 모두 크롬이다. 아이폰·아이패드·맥 사파리는 화면 크기와 이름표만 그 기기이고, 사파리 엔진의 동작은 `platforms-webkit.py`가 본다. 파이어폭스 엔진은 이 점검에 없다(이름표만 흉내 낸다).
- 접근성 점검(axe-core)에서 달력 칸은 '보이는 글(날짜 숫자)이 이름(12월 1일 화요일)에 없다'는 규칙에 걸린다. 숫자는 이름 안에 들어 있고 화면 읽기 프로그램에는 온전한 날짜가 낫다고 보아, 이 규칙은 달력 칸에 한해 참고로만 적는다. 설정 창의 제목 단계(h3부터 시작)도 참고로만 적힌다.
- 실제 기기에서만 알 수 있는 것: 설치한 앱의 아이콘(크롬이 OS에 만드는 아이콘), 사파리의 'Dock에 추가'와 '홈 화면에 추가', 윈도우 작업 표시줄, 안드로이드 런처의 마스크.
- 완료한 줄이 내려가는 움직임은 멈춰 놓고 잰 것이다. 휴대폰에서 매끄럽게 보이는지, 빠르기가 알맞게 느껴지는지는 직접 눌러 봐야 안다.
- 저장 실패는 저장 함수가 오류를 내게 해서 흉내 냈다. 브라우저 저장소를 실제로 가득 채워 본 것은 아니다.
