// 날짜 계산과 교회 절기. 날짜는 '2026-12-02' 모양의 글자(날짜 키)로 다룬다. 기준은 기기의 현지 시각이다.

import { FEATURES, CHURCH_DAYS } from './config.js';
import { TEXT, WEEKDAYS } from './text.js';

export const now = () => Date.now();
export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
export const pad2 = (n) => String(n).padStart(2, '0');
export const keyOf = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return keyOf(d); };
export const todayKey = () => keyOf(new Date());
export const fmtDay = (k) => { const d = parseKey(k); return TEXT.date.day(d.getMonth() + 1, d.getDate(), WEEKDAYS[d.getDay()]); };

// 그해의 부활절(그레고리력 계산법: Meeus, Jones, Butcher)
export function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), hh = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - hh - k) % 7, m = Math.floor((a + 11 * hh + 22 * l) / 451);
  const n = hh + l - 7 * m + 114;
  return new Date(y, Math.floor(n / 31) - 1, (n % 31) + 1);
}

// 그해의 절기를 { '2026-04-05': '부활절', … } 모양으로 돌려준다. 목록은 js/config.js의 CHURCH_DAYS
const churchCache = {};
export function churchDays(y) {
  if (churchCache[y]) return churchCache[y];
  const map = {}, e = easter(y), xmasWeekday = new Date(y, 11, 25).getDay();
  for (const d of CHURCH_DAYS) {
    let date = null;
    if (Number.isFinite(d.fromEaster)) date = new Date(e.getFullYear(), e.getMonth(), e.getDate() + d.fromEaster);
    else if (d.advent) date = new Date(y, 11, 25 - (xmasWeekday === 0 ? 7 : xmasWeekday) - 21);  // 성탄절 앞의 주일에서 3주 더 앞
    else if (d.month && d.day) date = new Date(y, d.month - 1, d.day);
    if (date) map[keyOf(date)] = d.name;
  }
  return (churchCache[y] = map);
}

// 그날의 절기 이름. 없으면 빈 글자
export const feastOf = (k) => (FEATURES.churchDays ? churchDays(Number(k.slice(0, 4)))[k] || '' : '');
