// 달력 탭. 펼친 달(ui.month)의 날짜 칸과, 고른 날(ui.day)의 요약을 그린다.

import { ITEM_STATE } from './config.js';
import { TEXT } from './text.js';
import { el, h, icon, activeEl, markToday } from './dom.js';
import { pad2, fmtDay, feastOf, krDayOf } from './dates.js';
import { itemsOf, countState } from './store.js';
import { ui } from './state.js';

// 그날 달력에 보일 이름(교회 절기, 공휴일, 명절)과 쉬는 날인지. 같은 이름은 한 번만
function dayMarks(key) {
  const feast = feastOf(key), kr = krDayOf(key);
  const names = [...new Set([feast, ...(kr ? kr.names : [])].filter(Boolean))];
  return { feast, names, off: !!(kr && kr.off), offNames: kr ? kr.offNames : [] };
}

export function renderCal() {
  const [y, m] = ui.month.split('-').map(Number);
  el.calTitle.textContent = TEXT.date.month(y, m);
  markToday(el.calToday, ui.day === ui.today && ui.month === ui.today.slice(0, 7));  // 오늘을 골랐고 오늘이 든 달을 펼쳤을 때
  const offset = new Date(y, m - 1, 1).getDay(), count = new Date(y, m, 0).getDate();  // 1일의 요일, 그 달의 날수
  const hadFocus = el.calGrid.contains(activeEl());
  const cells = [];
  for (let i = 0; i < offset; i++) cells.push(h('span', { class: 'cell blank', 'aria-hidden': 'true' }));
  for (let d = 1; d <= count; d++) {
    const key = `${y}-${pad2(m)}-${pad2(d)}`, wd = (offset + d - 1) % 7, items = itemsOf(key);
    const n = items.length, left = countState(items, ITEM_STATE.TODO), { feast, names, off } = dayMarks(key);
    // 색과 점은 css/app.css가 이 클래스를 보고 정한다
    let cls = 'cell';
    if (wd === 0) cls += ' sun'; if (wd === 6) cls += ' sat'; if (off) cls += ' off';
    if (key === ui.today) cls += ' today'; if (key === ui.day) cls += ' sel';
    if (n) cls += ' has'; if (n && !left) cls += ' alldone';
    let label = fmtDay(key);
    if (key === ui.today) label += TEXT.cal.labelToday;
    if (names.length) label += `, ${names.join(', ')}`;
    if (off && wd !== 0) label += TEXT.cal.labelOff;
    if (n) label += TEXT.cal.labelCount(n);
    const b = h('button', { type: 'button', class: cls, 'data-act': 'pick', 'data-day': key, 'aria-label': label,
      'aria-pressed': String(key === ui.day), 'aria-current': key === ui.today ? 'date' : null, tabindex: key === ui.day ? '0' : '-1' },
      h('span', { class: 'num', text: String(d) }));
    if (feast) b.append(icon('#st-xmas', 'feast'));
    cells.push(b);
  }
  while (cells.length % 7) cells.push(h('span', { class: 'cell blank', 'aria-hidden': 'true' }));
  el.calGrid.replaceChildren(...cells);
  el.calGrid.style.setProperty('--cal-rows', String(cells.length / 7));  // 이 달의 줄 수(4~6). css/app.css가 달력이 줄어들 수 있는 가장 낮은 높이를 여기서 셈한다
  if (!el.calGrid.querySelector('[tabindex="0"]')) { const first = el.calGrid.querySelector('button'); if (first) first.tabIndex = 0; }
  if (hadFocus) focusSelectedCell();
  renderSummary();
}
export function focusSelectedCell() { const c = el.calGrid.querySelector('.cell.sel') || el.calGrid.querySelector('[tabindex="0"]'); if (c) c.focus(); }

// 달력 아래의 요약: 고른 날, 절기·공휴일·명절, 남은 할 일
function renderSummary() {
  const key = ui.day, items = itemsOf(key), { names, offNames } = dayMarks(key);
  const left = items.filter((i) => i.state === ITEM_STATE.TODO), hold = countState(items, ITEM_STATE.HOLD);
  el.sumDay.replaceChildren(h('span', { text: fmtDay(key) }));
  if (key === ui.today) el.sumDay.append(h('span', { class: 'chip', text: TEXT.cal.today }));
  for (const name of names) el.sumDay.append(h('span', { class: offNames.includes(name) ? 'chip off' : 'chip', text: name }));
  let info = TEXT.cal.none;
  if (left.length) info = TEXT.cal.left(left.length, left[0].text);
  else if (hold) info = TEXT.cal.held(hold);
  else if (items.length) info = TEXT.cal.allDone(items.length);
  el.sumInfo.textContent = info; el.sumInfo.title = info;
}
