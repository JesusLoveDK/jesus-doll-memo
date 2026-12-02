// 어떤 기기와 브라우저에서 열렸는지 알아낸다.

const mq = (q) => { try { return window.matchMedia(q).matches; } catch { return false; } };

export const touchOnly = () => mq('(pointer: coarse)') && !mq('(any-pointer: fine)');  // 마우스 없이 손가락만 쓰는 휴대폰·태블릿
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isSafari = () => /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);
export const isFirefox = () => /Firefox\//.test(navigator.userAgent);
export const isMac = () => /Mac/.test(navigator.platform);
export const inAppWindow = () => mq('(display-mode: standalone)');                    // 주소창 없는 앱 창으로 열린 상태
export const onHomeScreen = () => inAppWindow() || navigator.standalone === true;     // 홈 화면이나 Dock에 설치해 연 상태
export const openedFromFile = () => location.protocol === 'file:';                    // 내려받은 파일을 더블클릭해 연 상태
