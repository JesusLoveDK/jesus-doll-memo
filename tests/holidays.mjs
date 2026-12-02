// 한국의 공휴일과 명절 계산 점검. 브라우저 없이 node로 돈다: node tests/holidays.mjs
// js/dates.js의 krDays가 돌려주는 쉬는 날(빨간 날)을 정부 발표와 맞춰 본다.
//   2025~2027: 우주항공청 월력요항(2027년은 2026-06-29 발표)과 노동절·제헌절 공휴일 지정(2026)
//   2028~2030: 아직 월력요항 전이라 현행 규칙과 한국천문연구원 음력으로 계산한 값(선거일, 임시공휴일은 정해지면 더한다)
// 음력 표(LUNAR_MONTHS)는 한국천문연구원 '달력자료'의 음력 달 첫날과 맞춰 본다.

import { krDays } from '../js/dates.js';
import { LUNAR_MONTHS } from '../js/config.js';

const want = {
  2025: '01-01 01-27 01-28 01-29 01-30 03-01 03-03 05-05 05-06 06-03 06-06 08-15 10-03 10-05 10-06 10-07 10-08 10-09 12-25',
  2026: '01-01 02-16 02-17 02-18 03-01 03-02 05-01 05-05 05-24 05-25 06-03 06-06 07-17 08-15 08-17 09-24 09-25 09-26 10-03 10-05 10-09 12-25',
  2027: '01-01 02-06 02-07 02-08 02-09 03-01 05-01 05-03 05-05 05-13 06-06 07-17 07-19 08-15 08-16 09-14 09-15 09-16 10-03 10-04 10-09 10-11 12-25 12-27',
  2028: '01-01 01-26 01-27 01-28 03-01 04-12 05-01 05-02 05-05 06-06 07-17 08-15 10-02 10-03 10-04 10-05 10-09 12-25',
  2029: '01-01 02-12 02-13 02-14 03-01 05-01 05-05 05-07 05-20 05-21 06-06 07-17 08-15 09-21 09-22 09-23 09-24 10-03 10-09 12-25',
  2030: '01-01 02-02 02-03 02-04 02-05 03-01 05-01 05-05 05-06 05-09 06-06 07-17 08-15 09-11 09-12 09-13 10-03 10-09 12-25',
};
// 한국천문연구원 달력자료의 음력 달 첫날(앞쪽 몇 달)
const kasi = {
  2026: '0217 0319 0417 0517 0615 0714',
  2027: '0207 0308 0407 0506 0605 0704 0802 0901 0930 1029 1128',
  2028: '0127 0225 0326 0425 0524 0722 0820 0919 1018 1116',  // 2028년은 윤5월(06-23)이 있어 표에서 뺀다
};
// 이름까지 보는 날
const named = {
  '2025-05-05': ['어린이날', '부처님오신날'], '2025-05-06': ['대체공휴일'], '2026-07-17': ['제헌절'], '2026-05-01': ['노동절'],
  '2026-06-03': ['지방선거일'], '2028-10-03': ['추석', '개천절'], '2026-03-03': ['정월대보름'], '2026-06-19': ['단오'],
};

const problems = [];
const check = (name, ok, detail = '') => { if (!ok) problems.push(name); console.log(`${ok ? '통과' : '어긋남'}  ${name}${detail ? '  ' + detail : ''}`); };

for (const [y, list] of Object.entries(want)) {
  const map = krDays(Number(y));
  const got = Object.keys(map).filter((k) => map[k].off).map((k) => k.slice(5)).sort().join(' ');
  const exp = list.split(' ').sort().join(' ');
  const miss = exp.split(' ').filter((d) => !got.includes(d)), extra = got.split(' ').filter((d) => !exp.includes(d));
  check(`${y}년 쉬는 날 ${exp.split(' ').length}일`, got === exp, miss.length || extra.length ? `빠짐 ${miss.join(',') || '-'} / 더함 ${extra.join(',') || '-'}` : '');
}
for (const [y, row] of Object.entries(kasi)) {
  const ours = LUNAR_MONTHS[y].split(' ').slice(0, row.split(' ').length).join(' ');
  check(`${y}년 음력 달 첫날`, ours === row, ours === row ? '' : ours);
}
for (const [k, names] of Object.entries(named)) {
  const e = krDays(Number(k.slice(0, 4)))[k];
  check(`${k} 이름`, !!e && names.every((n) => e.names.includes(n)), e ? e.names.join(',') : '없음');
}
// 같은 날 겹친 공휴일이 둘이어도 대체공휴일은 하루(2025-05-05), 겹친 날이 둘이면 이틀(2036 추석)
const subs = (y) => Object.entries(krDays(y)).filter(([, e]) => e.names.includes('대체공휴일')).map(([k]) => k);
check('2025년 5월 대체공휴일 하루', subs(2025).filter((k) => k.startsWith('2025-05')).length === 1);
check('2036년 추석 대체공휴일 이틀(10월 6일, 7일)', ['2036-10-06', '2036-10-07'].every((k) => subs(2036).includes(k)));
check('표에 없는 해도 멈추지 않는다(2060년 양력 공휴일만)', krDays(2060)['2060-08-15'] && !Object.values(krDays(2060)).some((e) => e.names.includes('설날')));

console.log(problems.length ? `\n어긋남 ${problems.length}건` : '\n모두 통과');
process.exit(problems.length ? 1 : 0);
