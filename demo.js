'use strict';
/* 월간 리포트 예시: 기록이 쌓이기 전에 최고 관리자가 분석 화면을 미리 본다. 숫자는 모두 폰에서 지어낸 것이고 서버에 보내거나 저장하지 않는다 */
let demo = false, demoBox = null;
const demoOn = () => demo && screen === 'report' && !!me()?.top && !peek;
/** 예시에서 오늘로 치는 날: 지난달 말일. 달이 꽉 차야 지난달과 비교하는 그림이 나온다 */
const demoToday = () => addDays(data.today.slice(0, 8) + '01', -1);
const repToday = () => demoOn() ? demoToday() : data.today;
const repGoods = () => demoOn() ? demoData().goods : products;
const DEMO_WHO = [['d1', '가온', '디자이너', 1.3, .9], ['d2', '나래', '디자이너', 1.1, 1.05], ['d3', '다온', '디자이너', 1, 1.2], ['d4', '라온', '디자이너', .8, .95], ['d5', '마루', '파트너', .5, 1.1], ['d6', '바다', '파트너', .4, 1]];   // 번호, 지어낸 이름, 하는 일, 쓰는 양, 약값 비율
const DEMO_KIND = [['염모제', 14, 18, 5500], ['조정색', 2, 9, 4500], ['탈색제', 2, 6, 28000], ['펌제', 5, 12, 13000], ['산화제', 3, 14, 9000], ['케어·기타', 3, 6, 15000], ['판매품', 3, 5, 19000], ['스타일링', 2, 5, 11000], ['공용품', 2, 4, 5000]];   // 종류, 제품 수, 한 달 개수, 가격이 없을 때 쓸 값
const DEMO_RATE = { 염색: .12, 펌: .09, 케어: .13 };
/** 같은 달에는 늘 같은 숫자가 나오게 한다 */
const dice = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function demoData() {
  const today = demoToday(), key = `${data.shop}|${today}|${products.length}`;
  if (demoBox?.key === key) return demoBox;
  const rnd = dice(20270102), end = today.slice(0, 7), months = Array.from({ length: 8 }, (_, i) => addMonth(end, i - 7)), goods = [], outs = [];
  for (const [kind, want, n, price] of DEMO_KIND) {
    const l = products.filter(p => p.kind === kind && (p.price ?? 0) <= 60000), k = Math.min(want, l.length);
    for (let i = 0; i < k; i++) { const p = l[Math.floor(i * l.length / k)]; goods.push({ ...p, price: p.price || price, per: Math.max(4, Math.round(n * (1.5 - i / k))), at: i }); }
  }
  const is = (p, k, i) => p.kind === k && p.at === i, gone = p => is(p, '염모제', 12) || is(p, '염모제', 13) || is(p, '케어·기타', 2), up = p => is(p, '염모제', 5) || is(p, '펌제', 2), down = p => is(p, '염모제', 3) || is(p, '펌제', 1);
  const whoBy = () => { let x = rnd() * total(DEMO_WHO, w => w[3]); return DEMO_WHO.find(w => (x -= w[3]) < 0) || DEMO_WHO[0]; };
  months.forEach((m, i) => {
    const day = daysIn(m), rows = [];
    for (const p of goods) {
      let left = gone(p) && i > 3 ? 0 : Math.round(p.per * [.85, .9, 1, .95, 1.05, .95, 1, 1.15][i] * (.9 + rnd() * .2) * (i === 7 ? up(p) ? 1.9 : down(p) ? .35 : 1 : 1));
      while (left > 0) {
        const n = Math.min(left, rnd() < .3 ? 2 : 1), w = whoBy(), x = rnd(), sell = GOODS.includes(p.kind), kind = sell ? (x < .6 ? '판매' : '내수') : p.kind === '공용품' || x < .1 ? '매장' : x < .2 ? '주문분' : '구매';
        rows.push({ day: `${m}-${String(1 + Math.floor(rnd() * day)).padStart(2, '0')}`, m, code: p.code, n, price: kind === '판매' ? 0 : p.price, kind, user: kind === '매장' ? 'STORE' : w[0], name: kind === '매장' ? '매장' : w[1], taker: w[1] });
        left -= n;
      }
    }
    outs.push(...rows.sort((a, b) => a.day.localeCompare(b.day)));
  });
  // 재고와 기준: 몇 개는 곧 떨어지고, 몇 개는 기준보다 많이 쓰게 둔다
  goods.forEach(p => { const two = pieces(outs.filter(o => o.code === p.code && o.m >= months[5])) / 92 * 14, low = is(p, '염모제', 0) ? 0 : is(p, '펌제', 0) ? .2 : is(p, '산화제', 0) ? .45 : is(p, '염모제', 2) ? .7 : 2; p.count = gone(p) ? 4 : Math.ceil(two * low); p.base = gone(p) ? 3 : is(p, '염모제', 5) || is(p, '펌제', 2) || is(p, '산화제', 0) ? Math.max(1, Math.floor(two * .6)) : Math.ceil(two * 1.4); });
  return demoBox = { key, today, months, goods, outs, ratio: demoRatio(months, goods, outs, rnd) };
}
/** 약값은 지어낸 꺼낸 기록에서 더하고, 매출은 그 약값에 맞춰 지어낸다 */
function demoRatio(months, goods, outs, rnd) {
  const kindOf = new Map(goods.map(p => [p.code, p.kind])), cat = k => k === '펌제' ? '펌' : k === '케어·기타' ? '케어' : '염색', rows = [];
  const use = outs.filter(o => o.user !== 'STORE' && ![...GOODS, '공용품'].includes(kindOf.get(o.code))), put = (p, m, c, s, v) => rows.push({ p, m, cat: c, s, c: v, r: s > 0 ? v / s : null, blank: 0 });
  months.forEach((m, i) => {
    const all = { 염색: [0, 0], 펌: [0, 0], 케어: [0, 0], 전체: [0, 0] };
    for (const [id, , , size, rate] of DEMO_WHO) {
      let s = Math.round(size * (1500 + rnd() * 500)) * 1000, c = 0;   // 커트 같은 다른 시술 매출
      for (const k of RCATS) {
        const v = money(use.filter(o => o.user === id && o.m === m && cat(kindOf.get(o.code)) === k)), sale = v ? Math.round(v / (DEMO_RATE[k] * rate * [1, 1.04, 1.1, 1.06, 1.12, 1.03, .97, .92][i] * (.93 + rnd() * .14)) / 1000) * 1000 : Math.round(size * 300) * 1000;
        put(id, m, k, sale, v); s += sale; c += v; all[k][0] += sale; all[k][1] += v;
      }
      put(id, m, '전체', s, c); all.전체[0] += s; all.전체[1] += c;
    }
    Object.entries(all).forEach(([k, [s, c]]) => put('ALL', m, k, s, c));
  });
  return { ok: true, me: '', admin: true, since: months[0] + '-01', months: months.map(m => ({ m, past: false, full: true })), names: Object.fromEntries(DEMO_WHO.map(w => [w[0], w[1]])), rows, miss: [], menus: {}, whos: {} };
}
/** 서버 대신 답한다. 모양은 서버의 ratio, stats, report와 같다 */
function demoCall(action, month) {
  const d = demoData(), sum = l => total(l, o => o.price * o.n);
  if (action === 'ratio') return d.ratio;
  if (action === 'stats') {
    const by = new Map();
    d.outs.forEach(o => { const k = o.m + '|' + o.code, x = by.get(k) || { m: o.m, code: o.code, n: 0, sum: 0, blank: 0, wish: 0 }; x.n += o.n; x.sum += o.price * o.n; by.set(k, x); });
    return { ok: true, since: d.months[0] + '-01', past: [], use: [...by.values()] };
  }
  const at = m => d.outs.filter(o => o.m === m), now = at(month), was = at(addMonth(month, -1)), prev = {}, last = {};
  was.forEach(o => { prev[o.user] = (prev[o.user] || 0) + o.price * o.n; }); d.outs.forEach(o => { last[o.code] = o.day; });
  const have = d.goods.filter(p => p.count > 0).map(p => ({ code: p.code, n: p.count, price: p.price, last: last[p.code] || null }));
  return { ok: true, month, first: d.months[0], outs: now, prev, jobs: Object.fromEntries(DEMO_WHO.map(w => [w[0], w[2]])), recv: { sum: Math.round(sum(now) * 1.04 / 100) * 100, n: Math.round(pieces(now) * 1.04), noPrice: 0 }, recvPrev: Math.round(sum(was) * 1.02 / 100) * 100,
    stock: { sum: sum(have), n: pieces(have), noPrice: 0 }, since: d.months[0] + '-01', idle: have.filter(x => x.last && x.last < addDays(d.today, -60)) };
}
/** 월간 리포트 맨 위의 예시 단추. 예시를 보는 동안에는 지어낸 숫자라는 띠가 화면을 내려도 따라온다 */
const demoBar = () => !me().top || peek || screen !== 'report' ? '' : demo ? '<div class="demobar"><span><b>예시 화면</b> 지어낸 숫자예요</span><button id="demo">실제 기록 보기</button></div>' : '<button class="big soft" id="demo" style="margin:4px 0 8px">예시로 보기</button>';
function bindDemo() { if ($('#demo')) $('#demo').onclick = () => { demo = !demo; rep = ra = st = null; repMonth = repJob = raMonth = stMonth = stQ = stSort = ''; raWho = 'ALL'; raCat = '전체'; closeSheet(); render(); scrollTo(0, 0); }; }
