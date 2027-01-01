'use strict';
/* MY약장: 쌤이 개인으로 가지고 있는 약. 본인 앞으로 꺼내면 저절로 더해지고, 다 쓴 것은 찍거나 눌러서 뺀다. 매장 재고와 정산은 바뀌지 않는다 */
const owns = () => data.own || [];
const ownN = code => Math.max(0, owns().find(o => o.code === code)?.n || 0);
/** 화면에서 먼저 바꾼다. 서버에서 다시 받으면 그 값으로 바뀐다 */
function ownMove(code, n) {
  data.own ??= [];
  const o = data.own.find(x => x.code === code);
  if (o) { o.n += n; o.last = data.today; } else data.own.push({ code, n, last: data.today });
}
/** 꺼낸 기록이 MY약장에 들어가는 것인지. 서버의 app.own과 같은 기준 */
const ownOut = o => o.user === me().id && ['구매', '주문분'].includes(o.kind) && !['취소', '아니에요'].includes(o.state);
function applyOwn(j) {
  if (j.action === 'ownUse') j.items.forEach(x => ownMove(x.code, -x.n));
  if (j.action === 'ownAdd') j.items.forEach(x => ownMove(x.code, x.n));
  if (j.action === 'ownSet') j.items.forEach(x => { j.prev ??= owns().find(o => o.code === x.code)?.n || 0; ownMove(x.code, x.n - j.prev); });
  if (j.action === 'ownUndo') j.back.forEach(x => ownMove(x.code, x.n));   // back: 되돌릴 때 더할 개수
}
function useOwn(items) {
  const id = newId(), n = total(items, x => x.n);
  push({ action: 'ownUse', id, items });
  toast(`${items.length === 1 ? nameOf(items[0].code) + ' ' : ''}${n}개 썼어요`, () => { push({ action: 'ownUndo', id: newId(), target: id, back: items }); redraw(); });
}

let ownQ = '', ownCat = '';   // ownCat: 펼친 종류. 재고 화면의 분류(CATS)와 같다
function drawOwn() {
  const all = owns().map(o => ({ ...o, p: products.find(p => p.code === o.code) })).filter(o => o.p), have = all.filter(o => o.n > 0), ro = me().readonly;
  const sum = have.reduce((s, o) => s + (o.p.price || 0) * o.n, 0), free = have.filter(o => o.p.price === null).length;
  $('#app').innerHTML = top_('MY약장') + (have.length ? `<div class="hero"><p class="sub">지금 가지고 있는 약</p><p class="num">${total(have, o => o.n)}<small>개</small></p><p class="sub">${have.length}종 · 입고가로 ${won(sum)}${free ? ` (가격 확인 중 ${free}종 빼고)` : ''}</p></div>` : '') +
    '<div class="two" style="margin-bottom:6px"><button class="big" id="use">쓴 약 찍기</button><button class="big soft" id="put">있던 약 넣기</button></div>' +
    (all.length > 8 ? `<div class="find"><label class="f" style="margin:0"><input id="q" type="search" autocomplete="off" placeholder="제품 이름이나 호수" aria-label="MY약장 찾기" value="${esc(ownQ)}"></label></div>` : '') +
    (all.length ? `<div class="cats my">${[['all', '전체'], ...CATS.slice(1)].map(([k, t]) => { const n = total(have.filter(o => k === 'all' || catOf(o.p) === k), o => o.n); return `<button class="cat c-${k}${n ? '' : ' none'}" data-c="${k}"><b>${t}</b><em>${n}개</em></button>`; }).join('')}</div><div id="list"></div>` : '<div class="empty" style="padding:8vh 0"><h2>아직 가지고 있는 약이 없어요</h2><p class="sub">내 이름으로 꺼낸 약은 여기에 저절로 들어와요.<br>전부터 가지고 있던 약은 직접 넣어 주세요.</p></div>') +
    (all.length ? '<p class="fine" style="padding:0 4px">내 이름으로 꺼낸 약은 저절로 들어와요. 여기서 바꿔도 매장 재고와 정산은 그대로예요.</p>' : '');
  bindTop();
  // 두 버튼은 약이 없어도, 미리보기에서도 늘 보인다 (사용자 요청). 미리보기에서는 누르면 알려 주기만 한다
  $('#use').onclick = () => ro ? toast(MSG.PEEK_OWN) : have.length ? openOwnScan('use') : toast('아직 가진 약이 없어요. 있던 약 넣기를 먼저 해 주세요');
  $('#put').onclick = () => ro ? toast(MSG.PEEK_OWN) : openOwnScan('add');
  if (!all.length) return;
  const show = () => {
    const q = all.length > 8 ? ownQ.trim() : '', ok = new Set(search(q, all.map(o => o.p)).map(p => p.code)), m = new Map();
    const hit = all.filter(o => ok.has(o.code) && (q || !ownCat || ownCat === 'all' || catOf(o.p) === ownCat)), shut = !q && !ownCat;   // shut: 아무 종류도 펼치지 않았다
    $$('[data-c]').forEach(b => b.setAttribute('aria-expanded', !q && b.dataset.c === ownCat));
    hit.filter(o => o.n > 0 && !shut).sort((a, b) => products.indexOf(a.p) - products.indexOf(b.p)).forEach(o => { const k = lineKey(o.p); if (!m.has(k)) m.set(k, []); m.get(k).push(o); });
    const gone = hit.filter(o => o.n <= 0).sort((a, b) => b.last.localeCompare(a.last));
    const name = o => `<b>${esc(full(o.p))}</b>`, open = (o, t) => ro ? `<span class="l">${t}</span>` : `<button class="l own" data-o="${esc(o.code)}">${t}</button>`;
    $('#list').innerHTML = (shut && have.length ? '<p class="sub" style="text-align:center;padding:22px 0 4px">종류를 누르면 가진 약이 펼쳐져요.</p>' : '') + ([...m].map(([k, l]) => `<p class="sec">${esc(k)}</p><div class="list">${l.map(o => `<div class="row">${open(o, `${name(o)}<em>${o.n}개 있음</em>`)}${ro ? '' : `<button class="link" data-use="${esc(o.code)}" aria-label="${esc(longName(o.p))} 1개 썼어요">1개 썼어요</button>`}</div>`).join('')}</div>`).join('') +
      (gone.length ? `<p class="sec">다 쓴 약</p><div class="list">${gone.map(o => `<div class="row">${open(o, `<b>${esc(longName(o.p))}</b><em>${o.n < 0 ? '<u>기록이 안 맞아요. 눌러서 개수를 고쳐 주세요</u>' : o.p.count === null ? '매장 재고는 아직 안 셌어요' : o.p.count > 0 ? `매장에 ${o.p.count}개 있어요` : '매장에도 없어요'}</em>`)}<i class="tag">0개</i></div>`).join('')}</div>` : '') || (shut ? '' : '<p class="sub empty">가지고 있는 약이 없어요.</p>'));
    $$('[data-use]').forEach(b => b.onclick = () => { useOwn([{ code: b.dataset.use, n: 1 }]); render(); });
    $$('[data-o]').forEach(b => b.onclick = () => showOwn(b.dataset.o));
  };
  if ($('#q')) $('#q').oninput = e => { ownQ = e.target.value; show(); };
  $$('[data-c]').forEach(b => b.onclick = () => {
    const k = b.dataset.c, q = all.length > 8 && ownQ.trim();
    ownCat = !q && ownCat === k ? '' : k; ownQ = ''; if ($('#q')) $('#q').value = ''; show();
  });
  show();
}
/** 개수 고치기와 지난 기록 */
async function showOwn(code) {
  const was = owns().find(o => o.code === code)?.n || 0; let n = Math.max(0, was);
  openSheet(`<h2>${esc(nameOf(code))}</h2><p class="sub">실제로 가진 개수와 다르면 고쳐 주세요.</p><div class="row" id="cnt"></div>
    <div class="stack" style="margin-top:12px"><button class="big" id="ok"></button><button class="big soft" id="x">닫기</button></div><p class="gap">지난 기록</p><div id="log"><p class="sub">불러오는 중</p></div>`);
  const paint = () => { $('#cnt').innerHTML = `<span class="l"><b>가진 개수</b></span>${stepper('n', n)}`; $('#ok').textContent = n === was ? '개수 그대로' : `${n}개로 고치기`; $('#ok').disabled = n === was; bindStepper('#cnt', (k, v) => { n = Math.min(999, Math.max(0, v)); paint(); }); };
  paint(); $('#x').onclick = closeSheet;
  $('#ok').onclick = () => { push({ action: 'ownSet', id: newId(), items: [{ code, n }] }); closeSheet(); render(); toast(`${n}개로 고쳤어요`); };
  const box = $('#log'); let r; try { r = await call({ action: 'ownLog', code }); } catch { r = {}; }
  if (!box.isConnected) return;
  box.innerHTML = !r.ok ? '<p class="sub">기록을 불러오지 못했어요.</p>' : r.log.map(x => `<div class="row"><span class="l"><b>${{ 사용: '썼어요', 추가: '있던 약 넣음', 맞춤: '개수 고침' }[x.kind] || esc(x.kind)}</b><em>${md(x.day)} ${esc(x.at)}</em></span><strong>${x.n > 0 ? '+' : ''}${x.n}개</strong></div>`).join('') || '<p class="sub">아직 기록이 없어요.</p>';
}

/* ---------- 찍어서 빼기, 넣기 ---------- */
let ownMode = 'use', ownBasket = [];
function openOwnScan(mode) { if (mode !== ownMode) ownBasket = []; ownMode = mode; go('ownscan'); }
function drawOwnScan() {
  const use = ownMode === 'use';
  $('#app').innerHTML = subTop(use ? '쓴 약 찍기' : '있던 약 넣기') + `<div class="cam"><video playsinline muted autoplay></video><div class="aim"></div><p>${use ? '다 쓴 약의 바코드를 비춰 주세요' : '가지고 있는 약의 바코드를 비춰 주세요'}</p></div>
    <div class="under"><span class="sub" id="cnt"></span><button class="link" id="find">이름으로 찾기</button></div><div id="basket"></div><div class="dock"><button class="big" id="next"></button></div>`;
  bindTop(); $('#find').onclick = findOwn;
  $('#next').onclick = () => {
    const items = ownBasket, n = total(items, x => x.n); ownBasket = [];
    if (use) useOwn(items); else { const id = newId(); push({ action: 'ownAdd', id, items }); toast(`${n}개 넣었어요`, () => { push({ action: 'ownUndo', id: newId(), target: id, back: items.map(x => ({ code: x.code, n: -x.n })) }); redraw(); }); }
    history.back();
  };
  drawOwnBasket();
  startCam(bc => {
    if (sharing(bc).length) return choose(bc, p => use ? ownN(p.code) > 0 : p.count > 0, p => { closeSheet(true); addOwn(p, p.pack === bc ? p.packQty : 1); }, findOwn);
    const p = findBarcode(bc);
    if (p) return addOwn(p, p.pack === bc ? p.packQty : 1);
    openSheet(`<h2>처음 보는 바코드예요</h2><p class="sub">이름으로 찾아서 골라 주세요.</p><div class="stack"><button class="big" id="ok">이름으로 찾기</button><button class="big soft" id="x">다시 찍기</button></div>`);
    $('#ok').onclick = findOwn; $('#x').onclick = closeSheet;
  });
}
function addOwn(p, n) {
  const x = ownBasket.find(b => b.code === p.code), max = ownMode === 'use' ? ownN(p.code) : 999, now = x?.n || 0;
  if (!max) return toast(`${longName(p)}: MY약장에 없어요`);
  if (now + n > max) toast(ownMode === 'use' ? `MY약장에는 ${max}개뿐이에요` : '999개까지 넣을 수 있어요');
  const k = Math.min(max, now + n);
  if (x) x.n = k; else ownBasket.unshift({ code: p.code, n: k });
  drawOwnBasket(p.code);
}
function drawOwnBasket(flash) {
  const use = ownMode === 'use';
  if (use) ownBasket = ownBasket.map(b => ({ ...b, n: Math.min(b.n, ownN(b.code)) })).filter(b => b.n > 0);   // 다른 폰에서 먼저 뺐을 수 있다
  const n = total(ownBasket, b => b.n);
  $('#cnt').textContent = n ? `${n}개 찍었어요` : '아직 찍은 게 없어요';
  $('#basket').className = n ? 'list' : '';
  $('#basket').innerHTML = !n ? `<p class="sub empty">${use ? '다 쓴 약을' : '가지고 있는 약을'} 찍으면 여기에 담겨요.</p>` : ownBasket.map(b => `<div class="row item ${flash === b.code ? 'flash' : ''}"><span class="l"><b>${esc(nameOf(b.code))}</b><em>${use ? `${ownN(b.code)}개 중` : `지금 ${ownN(b.code)}개`}</em></span>${stepper(b.code, b.n)}</div>`).join('');
  $('#next').disabled = !n; $('#next').textContent = n ? `${n}개 ${use ? '썼어요' : '넣기'}` : use ? '썼어요' : '넣기';
  bindStepper('#basket', (code, v) => { const x = ownBasket.find(b => b.code === code); x.n = Math.min(use ? ownN(code) : 999, Math.max(0, v)); if (!x.n) ownBasket = ownBasket.filter(b => b !== x); drawOwnBasket(); });
}
function findOwn() {
  const use = ownMode === 'use';
  openSheet(`<h2>이름으로 찾기</h2><p class="sub">${use ? 'MY약장에 있는 약만 나와요.' : '브랜드와 호수를 같이 넣으면 빨라요. 예: 밀본 7nb'}</p><label class="f"><input id="q" autocomplete="off" placeholder="제품 이름이나 호수" aria-label="제품 이름이나 호수"></label><div id="res"></div><button class="big soft" id="x">닫기</button>`);
  $('#x').onclick = closeSheet;
  const show = () => {
    const q = $('#q').value, l = use ? search(q, products.filter(p => ownN(p.code))) : q.trim() ? search(q, products) : [];
    $('#res').innerHTML = l.slice(0, 30).map(p => `<button class="row" data-code="${esc(p.code)}"><b>${esc(longName(p))}</b><span>${ownN(p.code) ? `${ownN(p.code)}개 있음` : esc(p.vol)}</span></button>`).join('') || (q.trim() ? `<p class="sub" style="margin-bottom:16px">${use ? 'MY약장에 없는 약이에요.' : '찾는 제품이 없어요. 관리자에게 알려 주세요.'}</p>` : '');
    $$('#res [data-code]').forEach(b => b.onclick = () => { closeSheet(true); addOwn(products.find(p => p.code === b.dataset.code), 1); });
  };
  $('#q').oninput = show; show(); $('#q').focus();
}
