'use strict';
/* 월간 리포트의 약 사용: 달마다 얼마나 썼는지, 곧 떨어질 약, 늘고 준 약, 기준 재고 점검 */
let st = null, stSort = '', stUnit = 'sum', stMonth = '', stQ = '';
const stKey = () => `${data.shop}|${me().id}` + (demoOn() ? '|demo' : '');
const STEP = 14, MIN = 3;   // 기준 재고는 2주에 한 번 주문하는 것으로 잡는다. 석 달에 3개도 안 쓴 약은 예상하지 않는다
async function loadStats() {
  const k = stKey(), r = demoOn() ? demoCall('stats') : await call({ action: 'stats', ...(view && { view }) });
  if (!data || k !== stKey()) return;
  if (r.ok) st = { ...digest(r), key: k };
  return r;
}
const daysIn = m => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate();
/** 달마다 기록이 있는 날 수를 함께 센다. 앱을 달 중간에 시작했거나 아직 안 끝난 달은 며칠치인지 알아야 비교할 수 있다 */
function digest(r) {
  const rows = [...r.past.map(x => ({ ...x, past: true, wish: 0, price: products.find(p => p.code === x.code)?.price ?? null })).map(x => ({ ...x, sum: (x.price ?? 0) * x.n, blank: x.price === null ? x.n : 0 })), ...r.use];
  const first = rows.length ? rows.reduce((a, x) => x.m < a ? x.m : a, '9999') : '', now = repToday().slice(0, 7), months = [];
  for (let m = first; m && m <= now; m = addMonth(m, 1)) {
    const past = r.past.some(x => x.m === m), from = !past && r.since?.slice(0, 7) === m ? +r.since.slice(8) : 1, to = m === now ? +repToday().slice(8) : daysIn(m);
    if (past || r.since && m >= r.since.slice(0, 7)) months.push({ m, past, from, to, days: to - from + 1, full: from === 1 && to === daysIn(m) });
  }
  const by = new Map(); rows.forEach(x => { if (!by.has(x.code)) by.set(x.code, {}); by.get(x.code)[x.m] = x; });
  // 최근 90일 이상이 될 때까지 가까운 달부터 모은다
  const win = []; let days = 0; for (const x of [...months].reverse()) { if (days >= 90) break; win.push(x); days += x.days; }
  const full = months.filter(x => x.full), last = full[full.length - 1], before = full.slice(-4, -1);
  return { rows, months, by, win, days, last, before };
}
const usedIn = (code, l) => l.reduce((s, x) => { const u = st.by.get(code)?.[x.m]; return s + (u ? u.n - u.wish : 0); }, 0);
const perDay = code => st.days >= 28 ? usedIn(code, st.win) / st.days : 0;
const round1 = n => String(Math.round(n * 10) / 10);
const daysLeft = p => Math.floor(Math.max(0, p.count) / perDay(p.code));
const waitN = code => demoOn() ? 0 : total(waiting().filter(o => o.code === code && !o.staff), leftOf);
const short = n => n >= 10000 ? `${Math.round(n / 10000).toLocaleString('ko-KR')}만` : Math.round(n).toLocaleString('ko-KR');
/** 막대그래프. list: [{m, past, v}] */
function bars(list, on, fmt) {
  const top = Math.max(1, ...list.map(x => x.v));
  return `<div class="bars">${list.map(x => `<button data-m="${x.m}" aria-pressed="${x.m === on}" aria-label="${monthName(x.m)} ${fmt(x.v)}"><em>${x.v ? short(x.v) : '0'}</em><span><i class="${x.past ? 'past' : ''}" style="height:${x.v / top * 100}%"></i></span><b>${Number(x.m.slice(5))}월</b></button>`).join('')}</div>
    ${list.some(x => x.past) ? `<p class="keys"><span><i class="past"></i>주문한 양</span>${list.some(x => !x.past) ? '<span><i></i>앱에서 꺼낸 양</span>' : ''}</p>` : ''}`;
}
const spanOf = x => x.full ? (x.past ? '한 달 주문한 양' : '한 달 꺼낸 양') : `${x.from}일부터 ${x.to}일까지 꺼낸 양`;
function drawStats() {
  $('#rep').innerHTML = '<div id="stats"></div>';
  if (st?.key === stKey()) return paintStats();
  $('#stats').innerHTML = '<p class="sub empty">불러오는 중이에요.</p>';
  const say = t => { if ($('#stats .empty')) $('#stats .empty').textContent = t; };
  loadStats().then(r => { if (!r || !$('#stats')) return; if (r.ok) paintStats(); else say(MSG[r.error] || MSG.SERVER); }).catch(() => say('연결하지 못했어요. 위의 상태를 눌러 다시 해 주세요.'));
}
function paintStats() {
  if (!st.months.length) { $('#stats').innerHTML = '<p class="sub empty">아직 꺼낸 기록이 없어요.<br>약을 꺼내면 여기에서 달마다 볼 수 있어요.</p>'; return; }
  const seen = repGoods().filter(p => p.count !== null), tap = (p, d, v) => `<button class="row" data-p="${esc(p.code)}"><i class="dot c-${catOf(p)}"></i><span class="l"><b>${esc(mixName(p))}</b><em>${d}</em></span><strong>${v}</strong></button>`;
  const ready = st.days >= 28, winName = `최근 ${st.days}일`;
  const soon = ready ? seen.filter(p => usedIn(p.code, st.win) >= MIN && daysLeft(p) < STEP).sort((a, b) => daysLeft(a) - daysLeft(b) || perDay(b.code) - perDay(a.code)) : [];
  const two = p => perDay(p.code) * STEP, over = ready ? repGoods().filter(p => p.base > 0 && two(p) > p.base).sort((a, b) => two(b) / b.base - two(a) / a.base) : [];
  // 판매품은 앱을 쓰기 전 기록이 없다. 최근 기간이 모두 앱 기록일 때만 안 나갔다고 말할 수 있다
  const rest = st.days >= 90 ? repGoods().filter(p => p.base > 0 && !usedIn(p.code, st.win) && (![...GOODS, '공용품'].includes(p.kind) || st.win.every(x => !x.past))) : [];
  const diff = st.last && st.before.length ? repGoods().map(p => { const now = usedIn(p.code, [st.last]), was = usedIn(p.code, st.before) / st.before.length; return { p, now, was, d: now - was }; }) : [];
  const up = diff.filter(x => x.d >= MIN).sort((a, b) => b.d - a.d), down = diff.filter(x => x.d <= -MIN).sort((a, b) => a.d - b.d);
  const box = (id, l, f, none) => l.length ? `<div class="list">${l.slice(0, 5).map(f).join('')}</div>${l.length > 5 ? `<button class="big soft" data-all="${id}" style="margin-top:10px">${l.length}개 모두 보기</button>` : ''}` : `<p class="sub" style="margin:0 4px">${none}</p>`;
  const wait = p => waitN(p.code) ? ` · 주문해 둔 ${waitN(p.code)}개` : '';
  const LIST = {
    soon: ['2주 안에 떨어질 약', soon, p => tap(p, `${Math.max(0, p.count)}개 남음 · 2주에 ${round1(two(p))}개${wait(p)}`, p.count <= 0 ? '<span class="red">없음</span>' : `${daysLeft(p) ? daysLeft(p) + '일쯤' : '하루 안'}`)],
    up: ['많이 늘어난 약', up, x => tap(x.p, `한 달 평균 ${round1(x.was)}개에서 ${x.now}개`, `+${round1(x.d)}개`)],
    down: ['많이 줄어든 약', down, x => tap(x.p, `한 달 평균 ${round1(x.was)}개에서 ${x.now}개`, `−${round1(-x.d)}개`)],
    over: ['기준보다 많이 쓰는 약', over, p => tap(p, `2주에 ${round1(two(p))}개 씀`, `기준 ${p.base}개`)],
    rest: ['석 달 동안 안 쓴 약', rest, p => tap(p, p.count === null ? '아직 안 셌어요' : `${Math.max(0, p.count)}개 남음`, `기준 ${p.base}개`)]
  };
  const part = (id, none) => box(id, LIST[id][1], LIST[id][2], none), few = '기록이 4주 쌓이면 볼 수 있어요.';
  const lastName = st.last && monthName(st.last.m), beforeName = st.before.length ? `${monthName(st.before[0].m)}${st.before.length > 1 ? `부터 ${monthName(st.before[st.before.length - 1].m)}까지` : ''}` : '';
  $('#stats').innerHTML = `<div id="flow"></div>
    <p class="sec">2주 안에 떨어질 약${soon.length ? ' ' + soon.length : ''}</p>${part('soon', ready ? '2주 안에 떨어질 것 같은 약이 없어요.' : few)}
    ${up.length || down.length ? `<p class="sec">많이 늘어난 약</p>${part('up', '크게 늘어난 약이 없어요.')}<p class="sec">많이 줄어든 약</p>${part('down', '크게 줄어든 약이 없어요.')}<p class="fine" style="padding:0 4px">${lastName}을 ${beforeName}의 한 달 평균과 비교했어요. ${MIN}개 이상 차이 나는 것만 보여요.</p>` : ''}
    <p class="sec">기준보다 많이 쓰는 약${over.length ? ' ' + over.length : ''}</p>${part('over', ready ? '기준 재고가 모자란 약이 없어요.' : few)}
    <p class="sec">기준은 있는데 석 달 동안 안 쓴 약${rest.length ? ' ' + rest.length : ''}</p>${part('rest', st.days >= 90 ? '모두 쓰고 있어요.' : '기록이 석 달 쌓이면 볼 수 있어요.')}
    ${demoOn() ? '' : '<button class="big soft" id="bases" style="margin-top:10px">기준 재고 고치러 가기</button>'}
    <p class="sec">제품 하나씩 보기</p><label class="f" style="margin:0"><input id="q" type="search" autocomplete="off" placeholder="제품 이름이나 호수" aria-label="제품 찾기" value="${esc(stQ)}"></label><div id="res"></div>
    <p class="fine">예상은 ${winName} 동안 쓴 양을 하루 평균으로 나눈 것이라 실제와 다를 수 있어요.${st.months.some(x => x.past) ? ' 앱을 쓰기 전 달은 꺼낸 기록이 없어 주문한 양으로 보여 주고, 금액은 지금 입고가로 계산했어요. 무료로 받은 산화제는 빠져 있어요.' : ''}</p>`;
  const bind = root => $$(root + ' [data-p]').forEach(b => b.onclick = () => showUse(b.dataset.p));
  const flow = () => {
    const l = st.months.slice(-8), rows = st.rows.filter(x => !stSort || sortOf(x) === stSort), val = m => total(rows.filter(x => x.m === m), x => x[stUnit]);
    if (!l.some(x => x.m === stMonth)) stMonth = (st.last && l.includes(st.last) ? st.last : l[l.length - 1]).m;
    const x = l.find(y => y.m === stMonth), fmt = v => stUnit === 'sum' ? won(v) : `${v}개`, none = stUnit === 'sum' ? total(rows.filter(y => y.m === stMonth), y => y.blank) : 0;
    $('#flow').innerHTML = `<div class="hero"><p class="sub">${monthName(x.m)} · ${spanOf(x)}</p><p class="num">${fmt(val(x.m))}</p>${none ? `<p class="sub"><span class="amber">가격 없는 제품 ${none}개는 빠져 있어요</span></p>` : ''}</div>
      <div class="seg">${[['sum', '금액'], ['n', '개수']].map(([k, t]) => `<button data-un="${k}" aria-pressed="${k === stUnit}">${t}</button>`).join('')}</div>
      <div class="seg four">${['', ...SORTS.map(s => s[0])].map(k => `<button data-so="${k}" aria-pressed="${k === stSort}">${k || '전체'}</button>`).join('')}</div>
      <div class="card">${bars(l.map(y => ({ ...y, v: val(y.m) })), stMonth, fmt)}</div>`;
    $$('#flow [data-m]').forEach(b => b.onclick = () => { stMonth = b.dataset.m; flow(); });
    $$('[data-un]').forEach(b => b.onclick = () => { stUnit = b.dataset.un; flow(); });
    $$('[data-so]').forEach(b => b.onclick = () => { stSort = b.dataset.so; flow(); });
  };
  const find = () => { const q = stQ.trim(), l = q ? search(q, repGoods()).slice(0, 20) : []; $('#res').innerHTML = q ? (l.length ? `<div class="list" style="margin-top:10px">${l.map(p => tap(p, st.by.has(p.code) ? `${winName} ${usedIn(p.code, st.win)}개` : '쓴 기록 없음', '')).join('')}</div>` : '<p class="sub" style="margin:10px 4px 0">해당하는 제품이 없어요.</p>') : ''; bind('#res'); };
  flow(); find(); bind('#stats');
  $('#q').oninput = e => { stQ = e.target.value; find(); };
  if ($('#bases')) $('#bases').onclick = () => go('bases');
  $$('[data-all]').forEach(b => b.onclick = () => { const [t, l, f] = LIST[b.dataset.all]; openSheet(`<h2>${t} ${l.length}</h2>${l.map(f).join('')}<button class="big soft" id="x" style="margin-top:16px">닫기</button>`); $('#x').onclick = closeSheet; bind('#sheet'); });
}
/** 제품 하나의 달마다 쓴 개수 */
function showUse(code) {
  const p = repGoods().find(x => x.code === code), l = st.months.slice(-8), n = usedIn(code, st.win), all = l.map(x => ({ ...x, v: st.by.get(code)?.[x.m]?.n || 0 })), line = (h, v) => `<div class="row"><span class="l"><b>${h}</b></span><strong>${v}</strong></div>`;
  openSheet(`<h2>${esc(mixName(p))}</h2><p class="sub">달마다 쓴 개수예요.</p>${bars(all, '', v => v + '개')}
    ${st.days >= 28 ? line('2주에 쓰는 양', n ? `${round1(perDay(code) * STEP)}개` : '최근에 안 씀') : ''}${line('지금 재고', p.count === null ? '아직 안 셌어요' : `${Math.max(0, p.count)}개`)}${waitN(code) ? line('주문해 둔 것', `${waitN(code)}개`) : ''}${line('기준 재고', p.base ? `${p.base}개` : '안 정함')}${n >= MIN && st.days >= 28 && p.count > 0 ? line('떨어질 때까지', `${daysLeft(p) || 1}일쯤`) : ''}
    <button class="big soft" id="x" style="margin-top:16px">닫기</button>`);
  $('#x').onclick = closeSheet;
}
