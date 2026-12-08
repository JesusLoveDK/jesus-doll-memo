// 어떤 기기와 브라우저에서, 어느 주소로 열렸는지 알아낸다.

import { MOVE } from './config.js';

const mq = (q) => { try { return window.matchMedia(q).matches; } catch { return false; } };

export const touchOnly = () => mq('(pointer: coarse)') && !mq('(any-pointer: fine)');  // 마우스 없이 손가락만 쓰는 휴대폰·태블릿
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// 화면 자판을 쓰는 휴대폰과 태블릿. 포인터 종류(touchOnly)가 아니라 운영체제로 가린다:
// 터치 화면이면서 마우스가 있다고 알리는 휴대폰이 있다(2026-12-03, 사용자의 안드로이드에서 touchOnly가 거짓이었다)
export const softKeyboard = () => isIOS() || /Android/i.test(navigator.userAgent);
export const isSafari = () => /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);
export const isFirefox = () => /Firefox\//.test(navigator.userAgent);
export const isMac = () => /Mac/.test(navigator.platform);
export const inAppWindow = () => mq('(display-mode: standalone)');                    // 주소창 없는 앱 창으로 열린 상태
export const onHomeScreen = () => inAppWindow() || navigator.standalone === true;     // 홈 화면이나 Dock에 설치해 연 상태
export const openedFromFile = () => location.protocol === 'file:';                    // 내려받은 파일을 더블클릭해 연 상태
export const atOldHome = () => !!MOVE.to && location.hostname === MOVE.from;           // 이사하기 전의 옛 주소로 연 상태(js/config.js의 MOVE)
export const reducedMotion = () => mq('(prefers-reduced-motion: reduce)');            // 기기에서 '움직임 줄이기'를 켠 상태

// 진단 정보와 의견에 붙이는 운영체제와 브라우저 이름. 틀려도 기능에는 영향이 없다
export function deviceSummary() {
  const ua = navigator.userAgent, d = navigator.userAgentData;
  let os = d && d.platform ? d.platform
    : /iPhone|iPod/.test(ua) ? 'iOS' : isIOS() ? 'iPadOS' : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  if (os === 'macOS' && isIOS()) os = 'iPadOS';
  const names = [['Edge', /Edg(?:A|iOS)?\/(\d+)/], ['Samsung Internet', /SamsungBrowser\/(\d+)/], ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/],
    ['Chrome', /(?:Chrome|CriOS)\/(\d+)/], ['Safari', /Version\/(\d+)[\d.]* (?:Mobile\/\S+ )?Safari/]];
  const hit = names.find(([, re]) => re.test(ua));
  return { os, browser: hit ? `${hit[0]} ${ua.match(hit[1])[1]}` : '' };
}
