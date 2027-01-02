'use strict';
/* 약값 비율: 시술로 번 돈에서 약값이 얼마인지. 염색, 펌, 케어로 나누고 지난달, 다른 쌤과 비교한다 */
let ra = null, raWho = 'ALL', raMonth = '', raCat = '전체';
const RCATS = ['염색', '펌', '케어'], RDOT = { 염색: 'k-dye', 펌: 'k-perm', 케어: 'k-care' }, RDRUG = { 염색: '염색약', 펌: '펌제', 케어: '케어 약' };
const raKey = () => `${data.shop}|${me().id}` + (demoOn() ? '|demo' : '');
async function loadRatio() {
  const k = raKey(), r = demoOn() ? demoCall('ratio') : await call({ action: 'ratio', ...(view && { view }), ...(peek && { as: peek }) });
  if (!data || k !== raKey()) return;
  if (r.ok) ra = { ...r, by: new Map(r.rows.map(x => [`${x.p}|${x.m}|${x.cat}`, x])), key: k };
  return r;
}
const raAt = (p, m, cat) => ra.by.get(`${p}|${m}|${cat}`);
const pct = r => r > 0 && r < .001 ? (r < .0001 ? '0.01% 미만' : `${Math.round(r * 1e4) / 100}%`) : `${Math.round(r * 1000) / 10}%`;
/** 지난번보다 올랐는지. 소수 첫째 자리까지 같으면 같은 것으로 본다. 약값이라 오르면 빨강, 내리면 초록이고 화살표와 글자를 같이 쓴다 */
function moved(r, was) {
  if (r == null || was == null) return null;
  const d = Math.round(r * 1000) - Math.round(was * 1000), n = Math.abs(d) / 10;
  return !d ? { c: '', s: '와 같아요', t: '=' } : d > 0 ? { c: 'up', s: '에서 올랐어요', t: `▲ ${n}%p` } : { c: 'down', s: '에서 내렸어요', t: `▼ ${n}%p` };
}
/** 더해서 꼭 100이 되는 정수 %. 나머지가 큰 것부터 1씩 올린다 */
function shares(l) {
  const sum = l.reduce((a, b) => a + b, 0); if (!sum) return l.map(() => 0);
  const x = l.map(v => v / sum * 100), out = x.map(Math.floor); let left = 100 - out.reduce((a, b) => a + b, 0);
  x.map((v, i) => [v - out[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { out[i]++; left--; } });
  return out;
}
/** 그 사람의 앞선 달 가운데 가장 가까운 달. 약값 기록이 한 달을 다 채운 달끼리만 비교한다 */
const before = (p, m, cat) => !ra.months.find(x => x.m === m)?.full ? undefined : [...ra.months].reverse().map(x => x.m < m && x.full ? raAt(p, x.m, cat) : null).find(x => x && x.r != null);
function drawRatio(root) {
  if (ra?.key === raKey()) return paintRatio(root);
  $(root).innerHTML = '<p class="sub empty">불러오는 중이에요.</p>';
  const say = t => { if ($(root + ' .empty')) $(root + ' .empty').textContent = t; };
  loadRatio().then(r => { if (!r || !$(root)) return; if (r.ok) paintRatio(root); else say(MSG[r.error] || MSG.SERVER); }).catch(() => say('연결하지 못했어요. 위의 상태를 눌러 다시 해 주세요.'));
}
function paintRatio(root) {
  const boss = ra.admin && !me().readonly && !demoOn(), up = boss ? `<button class="big ${ra.months.length ? 'soft' : ''}" id="up" style="margin-top:14px">매출 엑셀 올리기</button>` : '', bindUp = () => { if ($('#up')) $('#up').onclick = () => { sale = null; go('sales'); }; };
  if (!ra.months.length) { $(root).innerHTML = `<p class="sub empty">아직 올린 매출이 없어요.<br>${boss ? '쌤별 매출 엑셀을 올리면<br>약값이 몇 %인지 그래프로 보여 드려요.' : '관리자가 매출을 올리면 볼 수 있어요.'}</p>${up}`; bindUp(); return; }
  if (raWho !== 'ALL' && !ra.names[raWho]) raWho = 'ALL';
  const list = ra.months.slice(-8);
  if (!list.some(x => x.m === raMonth)) raMonth = list[list.length - 1].m;
  const mo = list.find(x => x.m === raMonth), all = raAt(raWho, raMonth, '전체'), r = all?.r, was = before(raWho, raMonth, '전체'), mv = moved(r, was?.r), who = raWho === 'ALL' ? '매장 전체' : `${ra.names[raWho]}님`;
  const cats = RCATS.map(cat => { const x = raAt(raWho, raMonth, cat), w = before(raWho, raMonth, cat); return { cat, x, w, mv: moved(x?.r, w?.r) }; });
  const chip = v => v ? `<span class="mv ${v.c}">${v.t}</span>` : '';
  const names = Object.keys(ra.names).map(id => ({ id, x: raAt(id, raMonth, '전체'), w: before(id, raMonth, '전체') })).filter(p => p.x).sort((a, b) => (b.x.r ?? -1) - (a.x.r ?? -1) || b.x.s - a.x.s), max = Math.max(.01, ...names.map(p => p.x.r || 0));
  const off = names.filter(p => p.id.startsWith('n:') && !p.x.c), miss = ra.miss.filter(x => x.m === raMonth), blank = all?.blank || 0;
  const none = !all ? '이 달에는 올린 매출이 없어요.' : r == null ? '이 달에는 비율을 낼 시술 매출이 없어요.' : '';
  $(root).innerHTML = `${raWho === 'ALL' ? '' : '<button class="link" id="allof" style="margin-top:10px">← 매장 전체로</button>'}
    <div class="hero"><p class="sub">${esc(who)} · ${monthName(raMonth)}</p>${none ? `<p class="sub" style="margin-top:8px">${none}</p>` : `<p class="ask">시술 매출 대비 약값</p><p class="num" style="margin-bottom:6px">${pct(r)}</p>
      ${mv ? `<p><span class="mv big_ ${mv.c}">${mv.c === 'up' ? '▲' : mv.c === 'down' ? '▼' : '='} ${monthName(was.m)} ${pct(was.r)}${mv.s}</span></p>` : ''}
      <div class="card" style="margin:14px 0 0;padding:4px 18px"><div class="row"><span class="l"><b>시술 매출</b></span><strong>${won(all.s)}</strong></div><div class="row" style="border-top:1px solid var(--line)"><span class="l"><b>약값</b></span><strong>${won(all.c)}</strong></div></div>
      <p class="fine" style="padding:0 4px">${blank ? `<span class="amber">가격 없는 제품 ${blank}개는 빠져 있어요</span>` : ''}</p>${mo.full ? '' : `<p class="note">${ra.since?.startsWith(raMonth) ? `약을 꺼낸 기록이 ${md(ra.since)}부터 있어요. 그 전의 약값은 0원으로 계산해서 실제보다 낮게 나와요.` : '이 달은 약값 기록이 없어 0원으로 계산했어요.'}</p>`}`}</div>
    <p class="sec">약값은 어디에 썼을까요?</p><div class="card">${stackBars(list)}</div>
    ${none ? '' : `<p class="sec">시술마다 약값이 얼마나 들까요?</p><div class="card"><div class="pies">${cats.map(({ cat, x, mv }) => `<div><b>${cat}</b>${pie(cat, x?.r)}<strong>${x?.r != null ? pct(x.r) : '매출 없음'}</strong>${chip(mv)}<em>${cat} 매출<br>${won(x?.s || 0)}</em><em>${RDRUG[cat]}<br>${won(x?.c || 0)}</em></div>`).join('')}</div>
      <p class="keys mid"><span><i class="sale"></i>시술 매출</span><span><i class="k-dye" style="background:var(--c)"></i><i class="k-perm" style="background:var(--c)"></i><i class="k-care" style="background:var(--c)"></i>그 가운데 약값</span></p>
      <p class="fine">노란 동그라미가 그 시술의 매출이고, 진한 조각이 약값이에요.${cats.some(c => c.mv) ? ` 화살표는 ${monthName(was.m)}과 비교한 거예요.` : ''}</p></div>`}
    <p class="sec">달마다 어떻게 변했을까요?</p><div class="seg four">${['전체', ...RCATS].map(k => `<button data-c="${k}" aria-pressed="${k === raCat}">${k}</button>`).join('')}</div>
    <div class="card" id="flowr">${ratioBars(list)}</div>
    ${names.length ? `<p class="sec">쌤별로 비교하기</p><div class="list">${names.map(p => { const v = moved(p.x.r, p.w?.r); return `<button class="row" data-w="${esc(p.id)}" ${p.id === raWho ? 'aria-current="true"' : ''}>${face(p.id, ra.names[p.id])}<span class="l"><b>${esc(ra.names[p.id])}${p.id === ra.me ? ' <i>나</i>' : ''}</b><span class="rt thin">${p.x.r > 0 ? `<i style="width:${p.x.r / max * 100}%"></i>` : ''}</span></span><strong>${p.x.r == null ? '-' : pct(p.x.r)}${chip(v)}</strong></button>`; }).join('')}</div><p class="fine" style="padding:0 4px">시술 매출 가운데 약값이 몇 %인지예요. 누르면 그 쌤의 보고서가 열려요.${off.length ? ` <span class="amber">${off.map(p => esc(ra.names[p.id])).join(', ')}: 앱 직원과 이어지지 않아 약값을 0원으로 계산했어요.</span>` : ''}</p>` : ''}
    ${miss.length ? `<p class="sec">매출 엑셀에 없는 이름</p><div class="list">${miss.map(x => `<div class="row"><span class="l"><b>${esc(x.name)}</b></span><strong>약값 ${won(x.c)}</strong></div>`).join('')}</div><p class="fine" style="padding:0 4px">매출이 없어서 위 계산에 넣지 않았어요.</p>` : ''}
    ${up}
    <p class="fine">약값은 쌤 이름으로 꺼낸 약의 입고가예요. 염색에는 염모제, 조정색, 탈색제, 산화제를, 펌에는 펌제를, 케어에는 케어·기타 제품을 넣었어요. 전체에는 커트 같은 다른 시술 매출도 들어가요. 매장 사용, 판매품, 스타일링, 공용품은 빠져요.${mo.past ? ' 앱을 쓰기 전 달은 주문한 약값으로 계산해서 실제 쓴 양과 다를 수 있어요.' : ''}</p>`;
  const again = () => { const y = scrollY; paintRatio(root); scrollTo(0, y); };
  $$(root + ' [data-m]').forEach(b => b.onclick = () => { raMonth = b.dataset.m; again(); });
  $$(root + ' [data-c]').forEach(b => b.onclick = () => { raCat = b.dataset.c; again(); });
  $$(root + ' [data-w]').forEach(b => b.onclick = () => { raWho = b.dataset.w; paintRatio(root); scrollTo(0, 0); });
  if ($('#allof')) $('#allof').onclick = () => { raWho = 'ALL'; paintRatio(root); scrollTo(0, 0); };
  bindUp();
}
/** 원그래프. 약값이 매출보다 많으면 꽉 채운다 */
function pie(cat, r) {
  const v = Math.min(1, r || 0), a = 2 * Math.PI * v, x = 50 + 48 * Math.sin(a), y = 50 - 48 * Math.cos(a);
  return `<svg class="pie ${RDOT[cat]}" viewBox="0 0 100 100" role="img" aria-label="${cat} 매출 가운데 약값 ${r == null ? '알 수 없음' : pct(r)}"><circle class="all" cx="50" cy="50" r="48"/>${v >= .9999 ? '<circle class="cut" cx="50" cy="50" r="48"/>' : v > 0 ? `<path class="cut" d="M50 50V2A48 48 0 ${v > .5 ? 1 : 0} 1 ${x.toFixed(3)} ${y.toFixed(3)}Z"/>` : ''}</svg>`;
}
/** 달마다 약값 전체를 100%로 놓고 염색약, 펌제, 케어로 나눈 막대 */
function stackBars(list) {
  const of = m => { const c = RCATS.map(k => Number(raAt(raWho, m, k)?.c || 0)); return { c, sum: total(c, x => x), p: shares(c) }; }, now = of(raMonth);
  return `<div class="bars stack100">${list.map(({ m }) => { const v = of(m); return `<button data-m="${m}" aria-pressed="${m === raMonth}" aria-label="${monthName(m)} ${v.sum ? RCATS.map((k, i) => `${RDRUG[k]} ${v.p[i]}%`).join(', ') : '약값 없음'}"><span>${v.sum ? `<i>${RCATS.map((k, i) => v.c[i] ? `<s class="${RDOT[k]}" style="flex:${v.c[i] / v.sum}">${v.p[i] >= 9 ? v.p[i] + '%' : ''}</s>` : '').reverse().join('')}</i>` : '<i class="no">없음</i>'}</span><b>${Number(m.slice(5))}월</b></button>`; }).join('')}</div>
    <p class="gap" style="margin:16px 0 0">${monthName(raMonth)} 약값 ${won(now.sum)}</p>${RCATS.map((k, i) => `<div class="rh" style="margin-top:8px"><span><i class="dot ${RDOT[k]}"></i>${RDRUG[k]} <b style="display:inline">${now.p[i]}%</b></span><strong style="font-size:16px;font-weight:600">${won(now.c[i])}</strong></div>`).join('')}`;
}
function ratioBars(list) {
  const v = list.map(x => ({ ...x, r: raAt(raWho, x.m, raCat)?.r })), top = Math.max(.01, ...v.map(x => x.r || 0));
  return `<div class="bars">${v.map(x => `<button data-m="${x.m}" aria-pressed="${x.m === raMonth}" aria-label="${monthName(x.m)} ${x.r == null ? '값 없음' : pct(x.r)}"><em>${x.r == null ? '-' : pct(x.r)}</em><span><i class="${x.past ? 'past' : ''}" style="height:${(x.r || 0) / top * 100}%"></i></span><b>${Number(x.m.slice(5))}월</b></button>`).join('')}</div>
    ${v.some(x => x.past && x.r != null) ? `<p class="keys"><span><i class="past"></i>주문한 약값</span>${v.some(x => !x.past && x.r != null) ? '<span><i></i>앱에서 꺼낸 약값</span>' : ''}</p>` : ''}<p class="fine">달을 누르면 그 달을 볼 수 있어요.</p>`;
}

/* ---------- 매출 엑셀 올리기 ---------- */
let sale = null;   // 읽은 파일과 고른 것. 저장하기 전까지 폰에만 있다
const SCATS = ['염색', '펌', '케어', '기타'];
const ROLE = {   // 앞에 있는 말일수록 먼저 고른다
  who: [/^(담당자?|담당 ?디자이너|디자이너|시술자|직원|직원명|담당자명|디자이너명)$/, /디자이너|담당|시술자|스타일리스트|선생|쌤|직원/],
  menu: [/^(상세 ?메뉴|세부 ?메뉴)$/, /^(시술|시술명|시술 ?메뉴|메뉴|메뉴명|시술 ?내역|시술 ?상품)$/, /시술.*(명|메뉴|내역|내용|항목)|메뉴|상품명|품목|서비스|내역|항목/],
  amount: [/^결제액$/, /^(실매출|실매출액|순매출|순매출액|실매출총합)$/, /실매출|순매출|실결제|결제 ?금액|매출액|매출 ?금액/, /판매 ?금액|금액|매출|합계|총액/],
  date: [/매출일|판매일|시술일|결제일|방문일|일자|날짜|일시/, /^일$|date/i],
  type: [/매출 ?구분|시술 ?구분|시술 ?분류|대분류|카테고리|구분|분류|유형|종류/]
};
const RNAME = { who: '쌤 이름', menu: '시술 이름', amount: '금액', date: '날짜', type: '구분' };
const toNum = v => { const s = String(v ?? '').replace(/[,\s원₩]/g, ''), neg = /^\(.*\)$/.test(s), n = s.replace(/[()]/g, ''); return /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(n) ? (neg ? -1 : 1) * Number(n) : null; };
/** 엑셀은 날짜를 1899-12-30부터 센 수로 적기도 한다 */
function toMonth(v) {
  const s = String(v ?? '').trim(), m = s.match(/^(20\d\d|\d\d)\s*[-./년]\s*(\d{1,2})(?!\d)/) || s.match(/^(20\d\d)(\d\d)\d\d(?!\d)/);
  if (m && +m[2] >= 1 && +m[2] <= 12) return `${m[1].length === 2 ? '20' + m[1] : m[1]}-${m[2].padStart(2, '0')}`;
  const n = Number(s); return n > 40000 && n < 60000 ? new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 864e5).toISOString().slice(0, 7) : '';
}
const toDay = v => { const m = String(v).trim().match(/^\d{2,4}\s*[-./년]\s*\d{1,2}\s*[-./월]\s*(\d{1,2})/) || String(v).match(/^\d{6}(\d\d)/), n = Number(v); return m ? +m[1] : n > 40000 && n < 60000 ? new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 864e5).getUTCDate() : 0; };
/** 시술 이름을 종류로. 염색이나 케어와 묶인 펌은 펌으로 센다 */
function catOfMenu(menu, type = '') {
  const of = s => /펌|파마|매직|셋팅|세팅|아이롱|볼륨|perm|^p$/i.test(s) ? '펌' : /염색|컬러|칼라|탈색|블리치|뿌리|새치|톤 ?(업|다운)|옴브레|발레아쥬|발레아주|하이라이트|브릿지|코팅|매니큐어|헤나|토닝|colou?r|toning|bleach|^tco$/i.test(s) ? '염색' : /클리닉|크리닉|케어|트리트|두피|스케일링|앰플|영양|단백질|모발|복구|스파|clinic|care|^tr\b/i.test(s) ? '케어' : '';
  return of(menu) || of(type) || '기타';
}
const NOT_WORK = /점판|제품|상품|판매|회원|정액|선불|적립|충전|쿠폰|티켓|외상|미수/;
const SUM_ROW = /^(총|전체)?\s*(합계|소계|총계|총합|누계|계)$/;
const cell = (r, i) => i >= 0 ? String(r[i] ?? '').trim() : '';
/** 제목 줄 찾기. 역할이 가장 많이 맞는 줄을 고른다 */
function findHead(rows) {
  let best = { score: 0, at: -1 };
  rows.slice(0, 40).forEach((r, at) => {
    const pick = {}, used = new Set();
    // 염색, 펌, 케어가 칸으로 나뉜 표
    const wide = r.map((h, i) => ({ i, h: String(h).trim() })).filter(x => x.h && x.h.length <= 12 && !/건|수량|횟수|비율|%|구분/.test(x.h) && (catOfMenu(x.h) !== '기타' || /^(커트|컷|드라이|기타)/.test(x.h)));
    for (const k of ['who', 'date', 'type', 'amount', 'menu']) { pick[k] = -1; for (const re of ROLE[k]) { const i = r.findIndex((h, i) => !used.has(i) && re.test(String(h).trim()) && String(h).length <= 20 && !(k === 'menu' && toNum(rows[at + 1]?.[i]) !== null) && !(k === 'amount' && /건|수량/.test(h))); if (i >= 0) { pick[k] = i; used.add(i); break; } } }
    const isWide = wide.length >= 2 && new Set(wide.map(x => catOfMenu(x.h))).size >= 2 && wide.some(x => toNum(rows[at + 1]?.[x.i]) !== null || toNum(rows[at + 2]?.[x.i]) !== null);
    const score = (pick.who >= 0) * 3 + (isWide ? 4 : (pick.menu >= 0) * 2 + (pick.amount >= 0) * 2 + (pick.type >= 0)) + (pick.date >= 0);
    if (score > best.score) best = { score, at, pick, wide: isWide ? wide.map(x => x.i) : null };
  });
  // 아는 제목이 하나도 없으면 첫 줄을 제목으로 보고 칸을 직접 고르게 한다
  return best.score ? best : { score: 0, at: rows.findIndex(r => r.filter(Boolean).length > 1), pick: { who: -1, menu: -1, amount: -1, date: -1, type: -1 }, wide: null };
}
function startSale(books, file) {
  const l = books.filter(b => b.rows.some(r => r.some(Boolean))).map(b => ({ ...b, head: findHead(b.rows) })).filter(b => b.head.at >= 0).sort((a, b) => b.head.score - a.head.score);
  if (!l.length) return null;
  const h = l[0].head, title = l[0].rows.slice(0, Math.max(h.at, 1)).flat().concat(file).map(s => String(s).match(/(20\d\d)\s*[-./년_ ]?\s*(0?[1-9]|1[0-2])(?!\d)/)).find(Boolean);
  // 쌤마다 시트가 따로면 제목 줄이 같은 시트를 모두 읽고 시트 이름을 쌤 이름으로 쓴다
  const same = l.filter(b => JSON.stringify(b.rows[b.head.at]) === JSON.stringify(l[0].rows[h.at]));
  return { file, sheets: same, cols: l[0].rows[h.at].map(String), pick: { ...h.pick }, wide: h.wide, month: title ? `${title[1]}-${title[2].padStart(2, '0')}` : addMonth(data.today.slice(0, 7), -1), who: {}, menus: {}, open: false };
}
const plain = s => String(s).replace(/\s|님|쌤|선생님?|디자이너|원장|실장|점장|부원장|팀장/g, '');
/** 파일의 이름과 앱 직원 짝. 전에 정한 짝, 같은 이름 순서. 비슷한 이름은 고르지 않는다 */
function staffFor(who) {
  if (who in sale.who) return sale.who[who];
  const old = ra?.whos?.[who]; if (old && data.staff.some(s => s.id === old)) return old;
  const l = data.staff.filter(s => plain(s.name) === plain(who)); return l.length === 1 ? l[0].id : '';
}
/** 고른 칸으로 달, 사람, 종류별 합계를 낸다 */
function readSale() {
  const { pick: p, wide } = sale, sum = new Map(), menus = new Map(), months = new Set(), days = {}; let used = 0, skip = 0, undated = 0;
  if (!wide && (p.amount < 0 || p.menu < 0 && p.type < 0) || p.who < 0 && sale.sheets.length < 2) return null;
  for (const s of sale.sheets) for (const r of s.rows.slice(s.head.at + 1)) {
    if (r.some(c => SUM_ROW.test(String(c).trim()))) continue;
    const who = p.who >= 0 ? cell(r, p.who) : s.name; if (!who || SUM_ROW.test(who) || who.length > 40 || toNum(who) !== null) continue;
    let m = sale.month; if (p.date >= 0) { m = toMonth(cell(r, p.date)); if (!m) { undated++; continue; } const d = toDay(cell(r, p.date)); if (d) { const x = days[m] ||= [d, d]; x[0] = Math.min(x[0], d); x[1] = Math.max(x[1], d); } }
    const type = p.menu >= 0 ? cell(r, p.type) : '', add = (menu, v) => {
      if (!v) return;
      const auto = catOfMenu(menu, type), cat = sale.menus[menu] || ra?.menus?.[menu] || auto, k = `${m}|${who}|${cat}`;
      const e = menus.get(menu) || { menu, cat, v: 0 }; e.v += v; menus.set(menu, e); months.add(m); sum.set(k, { m, who, cat, amount: (sum.get(k)?.amount || 0) + v }); used++;
    };
    if (wide) { wide.forEach(i => add(sale.cols[i].trim(), toNum(cell(r, i)))); continue; }
    if (type && NOT_WORK.test(type) && !/시술/.test(type)) { skip++; continue; }
    const menu = p.menu >= 0 ? cell(r, p.menu) : cell(r, p.type), v = toNum(cell(r, p.amount));
    if (p.menu < 0 && NOT_WORK.test(menu)) { skip++; continue; }
    if (v !== null) add(menu || type || '이름 없음', v);
  }
  return { rows: [...sum.values()], menus: [...menus.values()].sort((a, b) => b.v - a.v), months: [...months].sort(), days, used, skip, undated };
}
function drawSales() {
  $('#app').innerHTML = subTop('매출 엑셀 올리기') + '<div id="sale"></div>'; bindTop();
  if (ra?.key !== raKey()) loadRatio().then(r => { if (r?.ok && screen === 'sales') paintSale(); }).catch(() => {});   // 전에 정한 짝을 받는다
  paintSale();
}
function paintSale() {
  const box = $('#sale'), file = t => `<label class="big ${sale ? 'soft' : ''} pickfile">${t}<input type="file" id="file" accept=".xlsx,.xls,.csv,.txt,.html,.htm"></label>`;
  const bindFile = () => { $('#file').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    box.innerHTML = '<p class="sub empty">파일을 읽는 중이에요.</p>';
    let why = ''; try { sale = startSale(await readBook(f), f.name); if (!sale) why = '표를 찾지 못했어요. 쌤 이름, 시술 이름, 금액이 있는 파일인지 확인해 주세요.'; }
    catch (x) { sale = null; why = { OLD: '예전 엑셀 방식(.xls)이거나 비밀번호가 걸린 파일이에요. 엑셀에서 열어 “Excel 통합 문서(.xlsx)”로 저장한 다음 다시 올려 주세요.', BIG: '파일이 너무 커요. 한 달씩 나눠서 올려 주세요.' }[x.message] || '파일을 읽지 못했어요. 엑셀에서 열어 .xlsx로 다시 저장해 올려 주세요.'; }
    if (screen !== 'sales') return; paintSale(); if (why) $('#why').textContent = why;
  }; };
  const have = ra?.months || [];
  if (!sale) {
    box.innerHTML = `<p class="sub" style="margin:8px 4px 16px">쌤 이름, 시술 이름, 금액이 들어 있는 매출 엑셀을 골라 주세요. 여러 달이 한 파일에 있어도 돼요.</p>${file('엑셀 파일 고르기')}<p class="err" id="why" role="alert" style="margin-top:12px"></p>
      ${have.length ? `<p class="sec">올린 매출</p><div class="list">${[...have].reverse().map(x => { const a = total(Object.keys(ra.names), p => raAt(p, x.m, '전체')?.s || 0); return `<button class="row" data-del="${x.m}"><span class="l"><b>${monthName(x.m)}</b><em>${Object.keys(ra.names).filter(p => raAt(p, x.m, '전체')).length}명</em></span><strong>${won(a)}</strong></button>`; }).join('')}</div>` : ''}
      <p class="fine">파일은 폰 안에서만 읽어요. 손님 이름과 전화번호는 보내지 않고, 쌤마다 염색, 펌, 케어, 그 밖의 시술 합계만 저장해요.</p>`;
    $$('[data-del]').forEach(b => b.onclick = () => { const m = b.dataset.del;
      openSheet(`<h2>${monthName(m)} 매출을 지울까요?</h2><p class="sub">이 달의 약값 비율도 안 보여요. 엑셀을 다시 올리면 돌아와요.</p><div class="stack"><button class="big warn" id="yes">지우기</button><button class="big soft" id="x">그대로 두기</button></div>`);
      $('#x').onclick = closeSheet; $('#yes').onclick = async e => { const r = await act({ action: 'salesSave', months: [m], rows: [] }, e.target); if (r.ok) { await loadRatio().catch(() => {}); closeSheet(); paintSale(); toast('지웠어요'); } }; });
    return bindFile();
  }
  const d = readSale(), sel = (id, list, v) => `<select data-${id}>${list.map(([k, t]) => `<option value="${esc(String(k))}" ${String(k) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  const colList = k => [[-1, k === 'date' ? '없음 (달을 직접 고르기)' : '없음'], ...sale.cols.map((c, i) => [i, c.trim()]).filter(x => x[1])], now = data.today.slice(0, 7);
  const cols = `<details ${sale.open || !d ? 'open' : ''}><summary>${d ? '읽은 칸이 다르면 고치기' : '어느 칸을 읽을지 골라 주세요'}</summary>${Object.keys(RNAME).filter(k => !sale.wide || k === 'who' || k === 'date').map(k => `<label class="pickcol"><span>${RNAME[k]}</span>${sel('col="' + k + '"', colList(k), sale.pick[k])}</label>`).join('')}</details>`;
  const whos = d ? [...new Set(d.rows.map(x => x.who))].map(w => ({ w, id: staffFor(w), v: total(d.rows.filter(x => x.who === w), x => x.amount) })).sort((a, b) => !!a.id - !!b.id || b.v - a.v) : [], lost = whos.filter(x => !x.id).length;
  const late = d?.months.some(m => m > now), etc = d ? d.menus.filter(x => x.cat === '기타') : [], ids = whos.filter(x => x.id).map(x => x.id), dup = new Set(ids).size < ids.length;
  const dayless = sale.pick.date < 0, back = Array.from({ length: 13 }, (_, i) => addMonth(now, -i)); if (!back.includes(sale.month)) sale.month = back[1];
  // 약값은 한 달치인데 매출이 며칠치면 비율이 크게 나온다
  const part = m => { const x = d.days[m], end = m === now ? +data.today.slice(8) : daysIn(m); return x && (x[0] > 4 || x[1] < end - 4) ? `<p class="fine red">${x[0] === x[1] ? `${x[0]}일 하루치` : `${x[0]}일부터 ${x[1]}일까지`}만 들어 있어요. 1일부터 말일까지 뽑은 파일을 올려야 비율이 맞아요.</p>` : ''; };
  const menuRow = x => `<label class="pickcol"><span><b>${esc(x.menu)}</b><em>${won(x.v)}</em></span>${sel(`menu="${esc(x.menu)}"`, SCATS.map(c => [c, c === '기타' ? '그 밖' : c]), x.cat)}</label>`;
  box.innerHTML = `<p class="sub" style="margin:8px 4px 10px">${esc(sale.file)}</p>${cols}
    ${dayless ? `<label class="pickcol solo"><span><b>몇 월 매출인가요?</b></span>${sel('month', back.map(m => [m, monthName(m)]), sale.month)}</label>` : ''}
    ${!d || !d.rows.length ? '<p class="err" style="margin:14px 4px">아직 매출을 읽지 못했어요. 위에서 칸을 골라 주세요.</p>' : `${d.months.map(m => { const l = d.rows.filter(x => x.m === m), t = total(l, x => x.amount); return `<div class="card" style="margin-top:14px"><b>${monthName(m)} 시술 매출 ${won(t)}</b>${SCATS.map(c => { const v = total(l.filter(x => x.cat === c), x => x.amount); return `<div class="rh" style="margin-top:8px"><span class="sub"><i class="dot ${RDOT[c] || 'c-shop'}"></i>${c === '기타' ? '그 밖(커트 등)' : c}</span><strong>${won(v)}</strong></div>`; }).join('')}${part(m)}${have.some(x => x.m === m) ? '<p class="fine amber">이미 올린 달이에요. 저장하면 새 파일로 바뀌어요.</p>' : ''}</div>`; }).join('')}
      <p class="fine" style="padding:0 4px">${sale.wide ? '시술 칸' : `“${esc(sale.cols[sale.pick.amount])}” 칸`}을 매출로 읽었어요.${d.skip ? ` 점판, 회원권처럼 시술이 아닌 ${d.skip}줄은 뺐어요.` : ''}${d.undated ? ` <span class="amber">날짜가 없는 ${d.undated}줄은 뺐어요.</span>` : ''} 엑셀의 합계와 같은지 확인해 주세요.</p>
      <p class="sec">쌤 이름 짝 맞추기${lost ? ` <span class="red">${lost}명 남음</span>` : ''}</p><div class="list">${whos.map(x => `<label class="pickcol"><span><b>${esc(x.w)}</b><em>${won(x.v)}</em></span>${sel(`who="${esc(x.w)}"`, [['', '앱에 없음'], ...data.staff.map(s => [s.id, s.name])], x.id)}</label>`).join('')}</div><p class="fine" style="padding:0 4px">짝을 맞춰야 그 쌤의 약값과 이어져요. 한 번 정하면 다음부터 기억해요.${dup ? ' <span class="amber">두 이름을 같은 쌤으로 골랐어요. 한 사람으로 합쳐요.</span>' : ''}</p>
      ${sale.wide ? '' : `<details ${sale.openMenu ? 'open' : ''} id="mn"><summary>시술 종류 확인하기 (그 밖 ${etc.length}개)</summary>${[...etc, ...d.menus.filter(x => x.cat !== '기타')].slice(0, 200).map(menuRow).join('')}</details>`}
      ${late ? '<p class="err" style="margin:12px 4px 0">아직 오지 않은 달이 들어 있어요. 날짜 칸을 확인해 주세요.</p>' : ''}
      <div class="dock"><button class="big" id="save" ${late ? 'disabled' : ''}>저장하고 보고서 보기</button></div>`}
    ${file('다른 파일 고르기')}<p class="err" id="why" role="alert"></p>`;
  bindFile();
  const again = () => { const y = scrollY; paintSale(); scrollTo(0, y); };
  $$('[data-col]').forEach(s => s.onchange = () => { sale.pick[s.dataset.col] = +s.value; sale.open = true; again(); });
  $$('[data-who]').forEach(s => s.onchange = () => { sale.who[s.dataset.who] = s.value; again(); });
  $$('[data-menu]').forEach(s => s.onchange = () => { sale.menus[s.dataset.menu] = s.value; sale.openMenu = true; again(); });
  if ($('[data-month]')) $('[data-month]').onchange = e => { sale.month = e.target.value; again(); };
  if ($('#save')) $('#save').onclick = async e => {
    const r = await act({ action: 'salesSave', months: d.months, rows: d.rows.map(x => ({ ...x, amount: Math.round(x.amount), staff: staffFor(x.who) })), menus: sale.menus }, e.target);
    if (!r.ok) return;
    ra = null; raMonth = d.months[d.months.length - 1]; raWho = 'ALL'; sale = null; toast('저장했어요'); history.back();
  };
}
