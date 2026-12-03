# 점검 스크립트

고친 뒤 기기마다 앱이 바르게 도는지 보는 스크립트다. 사이트에는 쓰이지 않는다(GitHub Pages에는 함께 올라가지만 앱이 이 파일들을 부르지 않는다).
진짜 기기가 아니라 브라우저 엔진으로 흉내 낸 것이다. 실제 기기에서만 알 수 있는 것은 맨 아래에 적었다.

| 파일 | 보는 것 | 필요한 것 |
| --- | --- | --- |
| `serve.cjs` | 저장소를 배포 주소와 같은 경로(`/jesus-doll-memo/`)로 내어 준다. 다른 스크립트가 쓴다 | Node 18 이상 |
| `platforms-chrome.cjs` | 크롬 엔진으로 윈도우, 맥, 맥 사파리, 안드로이드, 아이폰, 아이패드(세로·가로), 낮은 창 8가지를 흉내 낸다. 받는 매니페스트, 아이콘 파일, 설치 가능 여부, 태블릿 배율, 추가·완료·새로 고침·메모·달력·설정, 위쪽 그림의 십자가(테마마다 보이는지, 가려지지 않는지, 누르면 말씀이 뜨는지), 키보드, 인터넷 없이 열기 | Node, `playwright` 패키지, 크롬 |
| `platforms-webkit.py` | 사파리 엔진(WebKitGTK)으로 아이폰 사파리, 맥 사파리, 아이패드 크기의 배율 | 우분투의 WebKitGTK, 가상 화면(xvfb) |
| `voc-diag-chrome.cjs` | 의견 보내기와 진단 정보 창. `js/config.js`에 적힌 폼 주소와 칸 번호가 앱이 받는 모양인지 본다. 진짜 폼으로는 보내지 않고, 가짜 폼 주소로 바꿔 내어 준 뒤 그 주소로 가는 요청을 가로채 보낸 칸과 값을 본다. 폼을 비우면 의견 칸이 사라지는 것, 인터넷이 없을 때 모아 두기와 돌아오면 보내기 | Node, `playwright`, 크롬 |
| `order-chrome.cjs` | 할 일 목록의 순서. 완료한 일이 잠시 뒤 아래로 내려가고 보류가 그 위에 모이는지, 완료를 풀면 원래 자리로 돌아오는지, 마우스로 끌기·손가락으로 꾹 눌러 끌기(크롬 개발자 도구의 터치 이벤트)·Alt+↑↓, 묶음 밖으로 끌리지 않는지, 끌었다 놓아도 완료로 바뀌지 않는지, 그냥 밀면 끌지 않는지, Esc로 그만두기, 새로 고친 뒤에도 순서가 남는지, 순서 값이 같은 예전 항목, 다른 기기의 고치기와 합치기, `FEATURES.doneLast`·`reorder`를 껐을 때. 끄는 모습을 찍는다 | Node, `playwright`, 크롬 |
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
node tests/order-chrome.cjs /tmp/jdm-order                  # 할 일의 순서: 완료 아래로, 끌기, Alt+↑↓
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

## 흉내 내는 방법과 한계

- 크롬 점검은 화면 크기, 터치, 브라우저 이름(`userAgent`, `userAgentData`, `navigator.platform`)만 바꾼다. 아이폰·아이패드·맥 사파리는 사파리처럼 `userAgentData`를 없앤다. 엔진은 크롬 그대로다.
- WebKitGTK는 터치를 흉내 내지 못한다. 그래서 사파리 엔진의 아이패드는 태블릿 배율(`--pad-zoom`)을 직접 넣어 배율이 바르게 그려지는지만 본다.
- 이 작업 환경처럼 인터넷이 막힌 곳에서는 웹 글꼴(Jua, Gowun Dodum)을 받지 못해 기본 글꼴로 보인다. 앱의 잘못이 아니다.
- 실제 기기에서만 알 수 있는 것: 설치한 앱의 아이콘(크롬이 OS에 만드는 아이콘), 사파리의 'Dock에 추가'와 '홈 화면에 추가', 윈도우 작업 표시줄, 안드로이드 런처의 마스크.
