// 화면 요소를 찾고 만드는 도우미. 다른 모듈은 요소를 여기서 가져다 쓴다.
// 여기의 id는 index.html의 id와 같아야 한다.

export const $ = (id) => document.getElementById(id);
export const desk = $('desk');          // 바탕과 메모지 전체. 고정하면 이 요소가 통째로 작은 창으로 옮겨 간다
export const app = $('app');            // 메모지(.pad)
export const holder = $('pip-holder');  // 메모지가 작은 창에 가 있는 동안 원래 창에 보이는 안내
export const el = {
  tabs: [...app.querySelectorAll('[role="tab"]')],
  tabList: app.querySelector('.tabs'),
  panels: { todo: $('panel-todo'), cal: $('panel-cal'), memo: $('panel-memo') },
  // 할 일 탭
  todoTitle: $('todo-title'), todoCount: $('todo-count'), todoBar: $('todo-bar'),
  carry: $('carry-btn'), list: $('todo-list'), empty: $('todo-empty'), emptyTitle: $('empty-title'), input: $('todo-input'),
  // 달력 탭
  calTitle: $('cal-title'), calGrid: $('cal-grid'), sumDay: $('sum-day'), sumInfo: $('sum-info'),
  // 메모지 탭
  memo: $('memo-text'), memoState: $('memo-state'),
  // 지난 할 일 알림
  remind: $('remind'), remindTitle: $('remind-title'), remindList: $('remind-list'),
  // 인형 이야기 카드
  story: $('story'), storyLink: $('story-link'),
  // 알림 띠, 설정 창, 위쪽 버튼, 인형
  toast: $('toast'), toastText: $('toast-text'), toastAct: $('toast-act'),
  pop: $('pop'), pinBtn: $('pin-btn'), pinLabel: $('pin-label'), setBtn: $('set-btn'), hideBtn: $('hide-btn'), closeBtn: $('close-btn'), dollWrap: $('doll-wrap'),
};

const SVGNS = 'http://www.w3.org/2000/svg';

// 요소를 만든다. h('button', { class: 'btn', text: '추가' }, 자식…). text는 글자 그대로 넣으므로 태그로 해석되지 않는다
export function h(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids) if (kid != null) n.append(kid);
  return n;
}

// index.html 앞쪽의 아이콘 모음(<symbol id="i-…">)에서 하나를 꺼내 쓴다
export function icon(ref, cls) {
  const s = document.createElementNS(SVGNS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  if (cls) s.setAttribute('class', cls);
  const u = document.createElementNS(SVGNS, 'use'); u.setAttribute('href', ref); s.append(u);
  return s;
}

// 지금 포커스가 있는 요소. 메모지가 작은 창으로 옮겨 가 있어도 맞는 문서를 본다
export const activeEl = () => app.ownerDocument.activeElement;
export const isTyping = () => { const a = activeEl(); return !!a && /^(INPUT|TEXTAREA)$/.test(a.tagName); };

// css/tokens.css의 값을 숫자로 읽는다. cssPx('--float-w') → 384
export const cssPx = (name) => parseFloat(getComputedStyle(desk).getPropertyValue(name)) || 0;
