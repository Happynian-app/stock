'use strict';
/* 월간 리포트: 한 달 약제비, 사람별 사용액, 많이 쓴 제품, 안 나가는 제품, 재고 금액 */
let repTab = 'ratio';   // 약값 비율, 약 사용(관리자), 금액
let rep = null, repMonth = '', repJob = '';   // repJob: 디자이너나 파트너만 볼 때
const repKey = m => `${data.shop}|${m}|${screen === 'myrep' ? 'mine' : 'all'}` + (demoOn() ? '|demo' : '');   // myrep은 본인 것만, 나머지는 매장 전체
const addMonth = (m, n) => { const [y, x] = m.split('-').map(Number); return new Date(Date.UTC(y, x - 1 + n, 1)).toISOString().slice(0, 7); };
const monthName = m => `${m.slice(0, 4) === data.today.slice(0, 4) ? '' : m.slice(0, 4) + '년 '}${Number(m.slice(5))}월`;
const money = l => l.reduce((s, o) => s + (o.price ?? 0) * o.n, 0);
const pieces = l => l.reduce((s, o) => s + o.n, 0);
const blank = l => pieces(l.filter(o => o.price === null));
const goodsOf = outs => [...new Set(outs.map(o => o.code))].map(code => { const l = outs.filter(o => o.code === code); return { code, l, n: pieces(l), sum: money(l) }; }).sort((a, b) => b.n - a.n || b.sum - a.sum);
/* 종류별 금액. 여기에 없는 종류는 모두 그 외로 센다 */
const SORTS = [['염색약', '염모제, 조정색, 탈색제', ['염모제', '조정색', '탈색제']], ['펌제', '', ['펌제']], ['그 외', '산화제, 케어, 스타일링, 판매품, 공용품', null]];
const sortOf = o => { const k = products.find(p => p.code === o.code)?.kind; return (SORTS.find(s => s[2]?.includes(k)) || SORTS[2])[0]; };
function sortBox(outs) {
  const all = money(outs);
  return `<p class="sec">종류별</p><div class="list">${SORTS.map(([t, d]) => {
    const l = outs.filter(o => sortOf(o) === t), v = money(l), none = blank(l);
    return `<button class="row" data-t="${t}"><span class="l"><b>${t}${all ? ` <i>${Math.round(v / all * 100)}%</i>` : ''}</b><em>${d ? d + ' · ' : ''}${pieces(l)}개${none ? ` <u>가격 없는 ${none}개 빠짐</u>` : ''}</em></span><strong>${won(v)}</strong></button>`;
  }).join('')}</div>`;
}
function bindSorts(r) {
  $$('[data-t]').forEach(b => b.onclick = () => {
    const t = b.dataset.t, l = r.outs.filter(o => sortOf(o) === t);
    openSheet(`<h2>${t} ${won(money(l))}</h2><p class="sub">${monthName(r.month)}에 ${pieces(l)}개, 개수가 많은 순서예요.</p>${goodsOf(l).map(goodRow).join('') || '<p class="sub">기록이 없어요.</p>'}<button class="big soft" id="x" style="margin-top:16px">닫기</button>`);
    $('#x').onclick = closeSheet;
  });
}
async function loadReport() {
  const m = repMonth, k = repKey(m), r = demoOn() ? demoCall('report', m) : await call(screen === 'myrep' ? { action: 'myReport', month: m, ...(peek && { as: peek }) } : { action: 'report', month: m, ...(view && { view }) });
  if (k !== repKey(repMonth)) return;   // 받는 사이에 달이나 매장을 바꿨다
  if (r.ok) rep = { ...r, key: k };
  return r;
}
function drawReport() {
  const at = screen, mine = at === 'myrep';
  if (at !== 'shopuse') {
    const tabs = [['ratio', '약값 비율'], ...(mine ? [] : [['use', '약 사용']]), ['money', mine ? '내 기록' : '금액']];
    $('#app').innerHTML = subTop(mine ? '내 월 보고서' : '월간 리포트') + demoBar() + `<div class="seg ${mine ? '' : 'three'}" style="margin:8px 0 0">${tabs.map(([k, t]) => `<button data-tab-r="${k}" aria-pressed="${k === repTab}">${t}</button>`).join('')}</div><div id="rep"></div>`;
    bindTop(); bindDemo();
    $$('[data-tab-r]').forEach(b => b.onclick = () => { repTab = b.dataset.tabR; render(); scrollTo(0, 0); });
    if (repTab === 'ratio') return drawRatio('#rep');
    if (repTab === 'use' && !mine) return drawStats();
  } else { $('#app').innerHTML = subTop('매장 사용 내역') + '<div id="rep"></div>'; bindTop(); }
  const now = repToday().slice(0, 7);
  if (!repMonth || repMonth > now) repMonth = now;
  const r = rep?.key === repKey(repMonth) ? rep : null, first = rep?.key.startsWith(data.shop + '|') ? rep.first : repMonth;
  $('#rep').insertAdjacentHTML('beforebegin', `<div class="weeknav"><button id="prev" aria-label="이전 달" ${repMonth <= first ? 'disabled' : ''}>${ICON_BACK}</button><span><b>${monthName(repMonth)}</b><em>${repMonth === now && !demoOn() ? '오늘까지' : '한 달 전체'}</em></span><button id="nxt" class="flip" aria-label="다음 달" ${repMonth >= now ? 'disabled' : ''}>${ICON_BACK}</button></div>`);
  const move = n => { repMonth = addMonth(repMonth, n); render(); };
  $('#prev').onclick = () => move(-1); $('#nxt').onclick = () => move(1);
  if (r) return (mine ? paintMine : at === 'shopuse' ? paintShop : paintReport)(r);
  $('#rep').innerHTML = '<p class="sub empty">불러오는 중이에요.</p>';
  const say = t => { if (screen === at && $('#rep .empty')) $('#rep .empty').textContent = t; };
  loadReport().then(x => { if (!x || screen !== at) return; if (x.ok) { drawReport(); paintSync(); awayBar(); } else say(MSG[x.error] || MSG.SERVER); }).catch(() => say('연결하지 못했어요. 위의 상태를 눌러 다시 해 주세요.'));
}
/** 본인 한 달 사용액. 다른 사람과 매장 금액은 서버가 보내지 않는다 */
function paintMine(r) {
  const sold = r.outs.filter(o => o.kind === '판매'); r = { ...r, outs: r.outs.filter(o => o.kind !== '판매') };   // 고객에게 판 것은 내가 쓴 금액이 아니다
  const of = k => r.outs.filter(o => o.kind === k), last = monthName(addMonth(r.month, -1)), none = blank(r.outs);
  const goods = goodsOf(r.outs);
  const line = (k, h, d) => `<div class="row" data-m="${k}"><span class="l"><b>${h}</b><em>${pieces(of(k))}개 · ${d}</em></span><strong>${won(money(of(k)))}</strong></div>`;
  const day = o => `<div class="row"><span class="l"><b>${esc(nameOf(o.code))} <i>${o.n}개</i></b><em>${md(o.day)}${o.order ? ' · 개인 주문 도착' : ''}${o.kind === '주문분' ? ' · 미리 주문한 제품' : o.kind === '내수' ? ' · 내수' : ''}${o.taker ? ` · ${esc(o.taker)}님이 대신 꺼냄` : ''}</em></span><strong>${o.price === null ? '가격 없음' : won(o.price * o.n)}</strong></div>`;
  $('#rep').innerHTML = `<div class="hero"><p class="sub">내가 쓴 약제 금액</p><p class="num">${won(money(r.outs))}</p><p class="sub">${r.prev ? `${last} 전체 ${won(r.prev)}` : `${last} 기록 없음`}${none ? `<br><span class="amber">가격 없는 제품 ${none}개는 빠져 있어요</span>` : ''}</p></div>
    <p class="sec">나눠 보기</p><div class="list">${line('구매', '매장에서 산 제품', '매장에 입금하는 금액')}${of('내수').length ? line('내수', '내수', '직접 쓰려고 산 제품') : ''}${line('주문분', '미리 주문한 제품', '내 정산에는 0원')}${sold.length ? `<div class="row" data-m="판매"><span class="l"><b>고객에게 판매</b><em>재고만 줄고, 위 금액에는 안 들어가요</em></span><strong>${pieces(sold)}개</strong></div>` : ''}</div>
    ${sortBox(r.outs)}
    <p class="sec">많이 쓴 제품</p>${goods.length ? `<div class="list">${goods.slice(0, 5).map(goodRow).join('')}</div>${goods.length > 5 ? `<button class="big soft" id="more" style="margin-top:10px">${goods.length}개 모두 보기</button>` : ''}` : '<p class="sub">꺼낸 제품이 없어요.</p>'}
    ${r.outs.length ? `<p class="sec">꺼낸 기록</p><div class="list">${[...r.outs].reverse().map(day).join('')}</div>` : ''}
    <p class="fine">1일부터 말일까지 꺼낸 날 기준이에요. 입금은 주마다 하니 입금할 금액은 내 정산에서 확인해 주세요. 취소한 것과 “아니에요”라고 답한 것은 빠져요.</p>`;
  bindSorts(r);
  if ($('#more')) $('#more').onclick = () => { openSheet(`<h2>많이 쓴 제품</h2><p class="sub">${monthName(r.month)} 개수가 많은 순서예요.</p>${goods.map(goodRow).join('')}<button class="big soft" id="x" style="margin-top:16px">닫기</button>`); $('#x').onclick = closeSheet; };
}
/** 매장 사용: 매장이 내는 약. 누가 언제 무엇을 꺼냈는지 */
let shopBy = 'day';
function paintShop(r) {
  const l = r.outs.filter(o => o.kind === '매장').reverse(), last = monthName(addMonth(r.month, -1)), none = blank(l), prev = r.prev.STORE;
  const row = (o, d) => `<div class="row"><span class="l"><b>${esc(nameOf(o.code))} <i>${o.n}개</i></b><em>${d}</em></span><strong>${o.price === null ? '가격 없음' : won(o.price * o.n)}</strong></div>`;
  const group = (key, d) => [...new Set(l.map(key))].map(k => { const x = l.filter(o => key(o) === k); return { k, x, sum: money(x) }; }).map(g => `<p class="sec split"><span>${d(g)}</span><span>${pieces(g.x)}개 · ${won(g.sum)}</span></p><div class="list">${g.x.map(o => row(o, key(o) === o.day ? `${esc(o.taker)}님이 꺼냄` : md(o.day))).join('')}</div>`).join('');
  const body = { day: () => group(o => o.day, g => md(g.k)), who: () => group(o => o.taker, g => `${esc(g.k)}님`), good: () => `<div class="list" style="margin-top:14px">${goodsOf(l).map(goodRow).join('')}</div>` };
  $('#rep').innerHTML = `<div class="hero"><p class="sub">매장이 쓴 약</p><p class="num">${won(money(l))}</p><p class="sub">${pieces(l)}개${prev ? ` · ${last} 전체 ${won(prev)}` : ''}${none ? `<br><span class="amber">가격 없는 제품 ${none}개는 빠져 있어요</span>` : ''}</p></div>
    ${l.length ? `<div class="seg three">${[['day', '날짜별'], ['good', '제품별'], ['who', '사람별']].map(([k, t]) => `<button data-b="${k}" aria-pressed="${k === shopBy}">${t}</button>`).join('')}</div><div id="use">${body[shopBy]()}</div>${sortBox(l)}` : '<p class="sub empty">이 달에는 매장 사용으로 꺼낸 약이 없어요.</p>'}
    <p class="fine">꺼내기에서 “매장 사용”을 고른 것만 모았어요. 금액은 꺼낸 날의 입고가로 계산하고, 취소한 것은 빠져요.</p>`;
  $$('[data-b]').forEach(b => b.onclick = () => { shopBy = b.dataset.b; $$('[data-b]').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#use').innerHTML = body[shopBy](); });
  bindSorts({ ...r, outs: l });
}
function paintReport(r) {
  const sold = r.outs.filter(o => o.kind === '판매'); r = { ...r, outs: r.outs.filter(o => o.kind !== '판매') };   // 판매 금액은 매출 시스템에서 본다. 여기서는 개수만
  const of = k => r.outs.filter(o => o.kind === k), all = money(r.outs), prev = Object.values(r.prev).reduce((a, b) => a + b, 0), none = blank(r.outs), last = monthName(addMonth(r.month, -1));
  const line = (h, d, v, id) => `<${id ? `button data-k="${id}"` : 'div'} class="row"><span class="l"><b>${h}</b><em>${d}</em></span><strong>${v}</strong></${id ? 'button' : 'div'}>`;
  const jobOf = id => r.jobs[id] || '', people = [...new Set(r.outs.filter(o => o.user !== 'STORE').map(o => o.user))].map(id => { const l = r.outs.filter(o => o.user === id); return { id, name: l[l.length - 1].name, job: jobOf(id), l, sum: money(l) }; }).sort((a, b) => b.sum - a.sum);
  if (!people.some(p => p.job === repJob)) repJob = '';
  const shown = people.filter(p => !repJob || p.job === repJob), jobs = ['디자이너', '파트너'].filter(j => people.some(p => p.job === j));
  const goods = goodsOf(r.outs);
  const idleSum = money(r.idle), miss = n => n ? ` <u>가격 없는 ${n}개 빠짐</u>` : '';
  $('#rep').innerHTML = `<div class="hero"><p class="sub">꺼낸 약제 금액</p><p class="num">${won(all)}</p><p class="sub">${prev ? `${last} 전체 ${won(prev)}` : `${last} 기록 없음`}${none ? `<br><span class="amber">가격 없는 제품 ${none}개는 빠져 있어요</span>` : ''}</p></div>
    <p class="sec">어디에 썼는지</p><div class="list">
      ${line('쌤 구매', '쌤이 매장에 입금하는 금액', won(money(of('구매'))), '구매')}
      ${line('디자이너 내수', '직접 쓰려고 산 제품, 매장에 입금하는 금액', won(money(of('내수'))), '내수')}
      ${line('미리 주문한 제품', '따로 주문해 앱에서는 0원', won(money(of('주문분'))), '주문분')}
      ${line('매장 사용', '교육과 매장 시술, 매장이 내는 비용', won(money(of('매장'))), '매장')}</div>
    <p class="sec">고객 판매</p><div class="list">${line('고객에게 판매한 제품', '위 금액에는 안 들어가요. 누르면 제품과 쌤이 보여요', `${pieces(sold)}개`, '판매')}</div>
    ${sortBox(r.outs)}
    <p class="sec">새로 들어온 약</p><div class="list">${line('택배로 들어온 금액', `${r.recv.n}개${r.recvPrev ? ` · ${last} ${won(r.recvPrev)}` : ''}${miss(r.recv.noPrice)}`, won(r.recv.sum))}</div>
    <p class="sec">사람별</p>${jobs.length ? `<div class="seg ${jobs.length > 1 ? 'three' : ''}">${['', ...jobs].map(j => `<button data-j="${j}" aria-pressed="${j === repJob}">${j || '전체'}</button>`).join('')}</div><p class="sub" style="margin:0 4px 10px">${repJob || '모두'} ${shown.length}명, ${won(shown.reduce((s, p) => s + p.sum, 0))}</p>` : ''}
    ${shown.length ? `<div class="list">${shown.map(p => `<button class="row" data-u="${esc(p.id)}">${face(p.id, p.name)}<span class="l"><b>${esc(p.name)}${p.job ? ` <i>${p.job}</i>` : ''}</b><em>${pieces(p.l)}개${r.prev[p.id] ? ` · ${last} ${won(r.prev[p.id])}` : ''}${miss(blank(p.l))}</em></span><strong>${won(p.sum)}</strong></button>`).join('')}</div>` : '<p class="sub">꺼낸 사람이 없어요.</p>'}
    <p class="sec">많이 쓴 제품</p>${goods.length ? `<div class="list">${goods.slice(0, 5).map((g, i) => goodRow(g, i)).join('')}</div>${goods.length > 5 ? `<button class="big soft" id="more" style="margin-top:10px">${goods.length}개 모두 보기</button>` : ''}` : '<p class="sub">꺼낸 제품이 없어요.</p>'}
    <p class="sec">지금 재고</p><div class="list">
      ${line('재고 총금액', `남은 ${r.stock.n}개${miss(r.stock.noPrice)}`, won(r.stock.sum))}
      ${r.idle.length ? line('60일 넘게 안 나간 제품', `${r.idle.length}가지 · ${pieces(r.idle)}개${miss(blank(r.idle))}`, won(idleSum), 'idle') : line('60일 넘게 안 나간 제품', r.since && r.since < addDays(repToday(), -60) ? '모두 최근에 나갔어요' : r.since ? `${md(addDays(r.since, 61))}부터 볼 수 있어요` : '재고를 세면 볼 수 있어요', '없음')}</div>
    <p class="fine">꺼낸 개수에 꺼낸 날의 입고가를 곱한 금액이에요. 시술에 실제로 쓴 양은 알 수 없어요. 취소한 것과 “아니에요”라고 답한 것은 빠져요.</p>`;
  const list = (t, d, rows) => { openSheet(`<h2>${t}</h2><p class="sub">${d}</p>${rows || '<p class="sub">기록이 없어요.</p>'}<button class="big soft" id="x" style="margin-top:16px">닫기</button>`); $('#x').onclick = closeSheet; };
  const outLine = who => o => `<div class="row"><span class="l"><b>${esc(nameOf(o.code))} <i>${o.n}개</i></b><em>${md(o.day)}${who && o.user !== 'STORE' ? ` · ${esc(o.name)}` : ''}${o.user === 'STORE' ? ` · ${esc(o.taker)}님이 꺼냄` : ''}${!who && o.kind === '주문분' ? ' · 미리 주문한 제품' : ''}${!who && o.kind === '내수' ? ' · 내수' : ''}</em></span><strong>${o.price === null ? '가격 없음' : won(o.price * o.n)}</strong></div>`;
  const TITLE = { 구매: '쌤 구매', 내수: '디자이너 내수', 주문분: '미리 주문한 제품', 매장: '매장 사용' };
  $$('[data-k]').forEach(b => b.onclick = () => {
    const k = b.dataset.k;
    if (k === 'idle') return list('60일 넘게 안 나간 제품', `모두 ${won(idleSum)}어치예요.`, r.idle.map(x => `<div class="row"><span class="l"><b>${esc(nameOf(x.code))}</b><em>${x.n}개 남음 · ${x.last ? `${md(x.last)}에 마지막으로 나감` : '한 번도 안 나감'}</em></span><strong>${x.price === null ? '가격 없음' : won(x.price * x.n)}</strong></div>`).join(''));
    if (k === '판매') return list('고객에게 판매한 제품', `${monthName(r.month)} ${pieces(sold)}개예요. 판매 금액은 매출 시스템에서 확인해 주세요.`, [...sold].reverse().map(o => `<div class="row"><span class="l"><b>${esc(nameOf(o.code))}</b><em>${md(o.day)} · ${esc(o.name)}님 판매${o.taker !== o.name ? ` · ${esc(o.taker)}님이 꺼냄` : ''}</em></span><strong>${o.n}개</strong></div>`).join(''));
    list(TITLE[k], `${monthName(r.month)} ${won(money(of(k)))}`, of(k).reverse().map(outLine(true)).join(''));
  });
  $$('[data-u]').forEach(b => b.onclick = () => { const p = people.find(x => x.id === b.dataset.u); list(`${esc(p.name)}님 ${won(p.sum)}`, `${monthName(r.month)}에 ${pieces(p.l)}개 꺼냈어요.`, [...p.l].reverse().map(outLine(false)).join('')); });
  $$('[data-j]').forEach(b => b.onclick = () => { repJob = b.dataset.j; const y = scrollY; render(); scrollTo(0, y); });
  bindSorts(r);
  if ($('#more')) $('#more').onclick = () => list('많이 쓴 제품', `${monthName(r.month)} 개수가 많은 순서예요.`, goods.map(goodRow).join(''));
}
const goodRow = (g, i) => `<div class="row"><span class="l"><b>${i + 1}. ${esc(nameOf(g.code))}</b><em>${g.l.every(o => o.price === null) ? '가격 없음' : won(g.sum)}</em></span><strong>${g.n}개</strong></div>`;
