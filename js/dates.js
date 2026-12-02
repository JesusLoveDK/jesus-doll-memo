// 날짜 계산, 교회 절기, 한국의 공휴일과 명절. 날짜는 '2026-12-02' 모양의 글자(날짜 키)로 다룬다. 기준은 기기의 현지 시각이다.

import { FEATURES, CHURCH_DAYS, KR_DAYS, KR_EXTRA_DAYS, LUNAR_MONTHS } from './config.js';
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

/* ───────── 한국의 공휴일과 명절 ───────── 목록은 js/config.js의 KR_DAYS, KR_EXTRA_DAYS, LUNAR_MONTHS */
// 음력 ly년 m월 d일의 날짜 키. 그 해가 표에 없으면 빈 글자
function lunarKey(ly, m, d) {
  const starts = (LUNAR_MONTHS[ly] || '').split(' '), first = starts[0], mmdd = starts[m - 1];
  if (!first || !/^\d{4}$/.test(mmdd || '')) return '';
  const y = m > 1 && mmdd < first ? ly + 1 : ly;  // 12월 첫날이 다음 해 1월로 넘어간 경우
  return keyOf(new Date(y, Number(mmdd.slice(0, 2)) - 1, Number(mmdd.slice(2)) + d - 1));
}
// 그해의 날을 { '2026-02-17': { names: ['설날'], offNames: ['설날'], off: true, … }, … } 모양으로 돌려준다. off는 쉬는 날(빨간 날)
const krCache = {};
export function krDays(y) {
  if (krCache[y]) return krCache[y];
  const map = {}, prefix = y + '-';
  const put = (k, name, off, rule) => {
    if (!k.startsWith(prefix)) return;
    const e = map[k] || (map[k] = { names: [], offNames: [], off: false, offCount: 0, rules: [] });
    if (!e.names.includes(name)) e.names.push(name);
    if (off) { e.off = true; e.offCount += 1; if (!e.offNames.includes(name)) e.offNames.push(name); }
    if (rule) e.rules.push(rule);
  };
  for (const d of KR_DAYS) {
    if (d.since && y < d.since) continue;
    const rule = d.sub && !(d.subSince && y < d.subSince) ? d.sub : '';
    const keys = d.lunar ? [y - 1, y].map((ly) => lunarKey(ly, d.lunar[0], d.lunar[1])).filter(Boolean)
      : d.month && d.day ? [`${y}-${pad2(d.month)}-${pad2(d.day)}`] : [];
    const around = d.around || 0;
    for (const k of keys) for (let i = -around; i <= around; i++) put(addDays(k, i), d.name, !!d.off, rule);
  }
  for (const [k, name] of Object.entries(KR_EXTRA_DAYS)) put(k, name, true, '');
  // 대체공휴일: 겹친 날마다 하루씩, 그다음 첫 평일(토요일, 일요일, 쉬는 날이 아닌 날)
  const rest = (k) => { const wd = parseKey(k).getDay(); return wd === 0 || wd === 6 || !!(map[k] && map[k].off); };
  for (const k of Object.keys(map).sort()) {
    const e = map[k], wd = parseKey(k).getDay();
    if (!e.rules.length) continue;
    const hit = e.offCount > 1 || e.rules.some((r) => (r === 'weekend' && (wd === 0 || wd === 6)) || (r === 'sunday' && wd === 0));
    if (!hit) continue;
    let s = addDays(k, 1);
    while (rest(s)) s = addDays(s, 1);
    put(s, TEXT.cal.substitute, true, '');
  }
  return (krCache[y] = map);
}
// 그날의 공휴일·명절. 없으면 null
export const krDayOf = (k) => (FEATURES.krDays ? krDays(Number(k.slice(0, 4)))[k] || null : null);
