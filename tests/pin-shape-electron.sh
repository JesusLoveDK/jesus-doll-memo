#!/bin/sh
# 진짜 창으로 보는 윤곽 점검을 돌린다(리눅스). 가상 화면(Xvfb)에 창 관리자(openbox)와 합성기(picom)를 띄우고 그 안에서 Electron을 연다.
# 준비물: electron(npm), xvfb, openbox, picom, xdotool, imagemagick. tests/README.md의 '윤곽만 보이는 창'을 본다.
# 쓰는 법: sh tests/pin-shape-electron.sh [결과 폴더]
#   ELECTRON=electron 실행 파일의 경로 (기본: node_modules/.bin/electron)
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-/tmp/jdm-pin-electron}"
ELECTRON="${ELECTRON:-$ROOT/node_modules/.bin/electron}"
DIR="$(mktemp -d)"
node "$ROOT/tools/make-single.mjs" artifact "$DIR/index.html" > /dev/null
mkdir -p "$OUT"
export JDM_OUT="$OUT" JDM_ARTIFACT_DIR="$DIR"
exec xvfb-run -a -s "-screen 0 1400x900x24" sh -c '
  xsetroot -solid "#3d5f8f" 2>/dev/null || true
  openbox >/dev/null 2>&1 &
  picom --backend xrender --no-fading-openclose >/dev/null 2>&1 &
  sleep 1.5
  "$0" "$1" --no-sandbox > "$JDM_OUT/electron.log" 2>&1; code=$?
  grep -v -e "^\[[0-9]*:" -e "dbus" -e "Gtk-" -e "libva" "$JDM_OUT/electron.log"   # 크롬이 가상 화면에서 내는 잔소리는 뺀다
  exit $code
' "$ELECTRON" "$ROOT/tests/pin-shape-electron/main.cjs"
