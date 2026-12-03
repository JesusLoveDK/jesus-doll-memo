# 사용 안내서와 인스타 카드 만들기

키링을 받는 분들께 드리는 사용 안내서 PDF 두 가지와 인스타그램에 올리는 카드 11장을 만드는 스크립트다. 사이트에는 쓰이지 않는다(GitHub Pages에는 함께 올라가지만 앱이 이 파일들을 부르지 않는다).

앱 화면은 지금 저장소의 파일을 띄워 찍는다. 그래서 앱을 고친 뒤 다시 돌리면 안내서와 카드의 그림도 새 화면으로 바뀐다. 글은 바뀌지 않으니 동작이 달라졌으면 `build.py`와 `ig.py`의 글을 함께 고친다.

## 만드는 것

| 결과 | 크기 |
| --- | --- |
| `예수님-인형-메모지-사용-안내서-A4.pdf` | A4, 8쪽. 인쇄해서 나눠 드리는 판 |
| `예수님-인형-메모지-사용-안내서-휴대폰.pdf` | 108×234mm, 18쪽. 휴대폰 화면 비율, 메신저로 보내는 판 |
| `instagram/메모지-사용법-01.png` ~ `11.png` | 1080×1350(인스타그램 세로 4:5) |
| `work/` | 중간 결과. 앱 스크린샷(`shots/`, `shots-ig/`), 번호 표시 자리(`rects.json`), HTML |

쪽수와 장 수는 판 2026-12-03.6에서 만든 값이다. 글이나 화면이 바뀌면 달라질 수 있다.

## 파일

| 파일 | 하는 일 |
| --- | --- |
| `make.cjs` | 처음부터 끝까지 돌린다. 스크린샷 → HTML → PDF와 카드 → 확인 |
| `shots.cjs` | 앱에 보기 글을 넣고 아이폰 크기(안내서 390×844, 카드 390×700)와 윈도우 크롬 창(440×752)으로 찍는다. 인형을 누른 모습(`doll`), 십자가를 누른 모습(`verse`), 인형 이야기 카드(`story`)도 찍는다. 찍는 날은 `SHOT_TIME`(2026년 12월 2일)으로 고정한다 |
| `build.py` | 안내서 HTML. 글은 `BODY`, 쪽 모양은 `A4_CSS`와 `PHONE_CSS`에 있다 |
| `ig.py` | 카드 HTML. 카드마다 글은 `S`에 있고, 장 수는 `N`이다 |
| `check_qr.py` | 카드 2번과 두 PDF 표지의 QR 코드가 사이트 주소로 읽히는지 본다 |
| `check_pages.py` | 두 PDF에 통째로 빈 쪽이 없는지 본다 |

판(`APP.version`)은 `js/config.js`에서 읽어 표지에 적는다. 앱 아이콘은 `icons/icon-512.png`를 쓴다.

## 돌리는 법

저장소 맨 위 폴더에서 실행한다. 하나라도 어긋나면 끝 코드가 1이고, 어긋난 항목을 적어 준다.

```
npm install --no-save playwright @fontsource/jua @fontsource/gowun-dodum   # 처음 한 번
python3 -m pip install segno                                                 # 처음 한 번(QR 코드)
python3 -m pip install opencv-python-headless numpy                          # 처음 한 번, 없어도 된다(QR 읽기 확인, 빈 쪽 확인)
node tools/manual/make.cjs                    # 결과는 tools/manual/build/ (git에 올라가지 않는다)
node tools/manual/make.cjs /tmp/jdm-manual    # 결과 폴더를 정할 때
```

- 크롬은 `CHROME` 환경 변수로 경로를 준다. 없으면 `/usr/bin/google-chrome`, 그것도 없으면 playwright의 크로미움을 쓴다(`npx playwright install chromium`).
- 파이썬은 `PYTHON` 환경 변수로 바꾼다(기본 `python3`).
- PDF 표지의 QR 확인과 빈 쪽 확인에는 poppler의 `pdftoppm`이 쓰인다. 없으면 QR은 카드만 보고, 빈 쪽 확인은 건너뛴다.

## 확인하는 것

- 앱의 웹 글꼴(Jua, Gowun Dodum)을 불러왔는지. 인터넷이 막힌 곳에서도 같게 나오도록 npm의 fontsource 파일을 쓴다
- 번호 표시를 올릴 자리를 화면에서 모두 찾았는지, 앱에 오류가 없었는지
- 안내서에 비어 있는 그림이 없는지, 카드 밖으로 나간 글이 없는지, 카드가 1080×1350인지
- QR 코드가 `https://jesuslovedk.github.io/jesus-doll-memo/`로 읽히는지
- PDF에 통째로 빈 쪽이 없는지. 글이 쪽 끝에 딱 맞게 차면 다음 쪽이 비어서 나온다. 이럴 때는 `build.py`에서 그 장의 글을 한두 줄 줄인다

같은 저장소에서 두 번 돌리면 PNG가 똑같이 나온다(찍는 날 고정, 움직임 줄이기, 보기 글의 순서 고정). 앱을 고친 뒤 돌려서 달라진 그림이 있으면 앱의 변화 때문이다.

## 눈으로 볼 것

확인은 넘침과 빈 그림, 빈 쪽만 잡는다. 줄이 어색하게 바뀌는 곳(마지막 줄에 한 낱말만 남는 것, 쪽 끝에 남는 빈칸, 글 몇 줄만 넘어간 쪽)은 결과를 열어 눈으로 본다. 카드에서는 `ig.py`의 글에 `<br>`을 넣어 줄을 나눈다.
