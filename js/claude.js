// Claude 안에서 열렸을 때만 있는 런타임(계정 저장소, 데스크톱 창)을 찾는다.
// 주소로 여는 사이트판에서는 index.html의 site-only 구간이 __JDM_STANDALONE__을 켜 두어 바로 '없음'이 된다.

import { TIMING } from './config.js';

const hasRuntime = () => !!window.claude && typeof window.claude.use === 'function';

// 런타임이 있으면 true, 없으면 false로 끝나는 약속. 런타임은 스크립트가 시작한 조금 뒤에 붙기도 해서 잠깐 기다려 본다
export const runtimeReady = new Promise((resolve) => {
  if (window.__JDM_STANDALONE__ === true) { resolve(false); return; }
  if (hasRuntime()) { resolve(true); return; }
  let n = 0;
  const t = setInterval(() => {
    if (hasRuntime()) { clearInterval(t); resolve(true); } else if (++n >= TIMING.runtimeTries) { clearInterval(t); resolve(false); }
  }, TIMING.runtimePoll);
});

// 런타임의 기능 하나를 꺼낸다. use('db'), use('user'), use('desktop'). 없으면 null
export const use = async (name) => {
  try { return (await runtimeReady) ? await window.claude.use(name) : null; } catch { return null; }
};
