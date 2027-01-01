'use strict';
/* 앱에서 주문하기: 쌤의 개인 주문 신청, 관리자의 매장 주문, 기준 재고 */
const wishes = () => data.wishes || [];
const myWishes = () => wishes().filter(w => w.staff === me().id);
const newWishes = () => me().admin ? wishes().filter(w => w.state === '신청') : [];
const arrived = () => myWishes().filter(w => w.state === '주문' && w.got > 0);
const wishName = w => w.code ? nameOf(w.code) : w.raw;
function wishTag(w) {
  const [c, t] = w.state === '신청' ? ['', '확인 전'] : w.state === '거절' ? ['red', '주문 안 함'] : w.state === '가져감' ? ['green', '받음'] : w.got >= w.n ? ['green', '도착'] : w.got ? ['amber', `${w.got}개 도착`] : w.closed ? ['red', '주문 안 됨'] : ['amber', '주문함'];
  return `<i class="tag ${c}">${t}</i>`;
}

/* ---------- 쌤: 개인 주문 ---------- */
function wishCards() {
  const a = arrived(), going = myWishes().filter(w => w.state === '신청' || w.state === '주문' && !w.got && !w.closed).length;
  return a.map(w => `<div class="card"><b>주문한 약이 도착했어요</b><p class="sub">${esc(wishName(w))} ${w.got}개${w.got < w.n ? ` (주문 ${w.n}개)` : ''}<br>정산에 이미 들어갔어요. 꺼내기에서 찍지 말고 그대로 가져가세요.</p><button class="big" data-got="${esc(w.id)}">가져갔어요</button></div>`).join('') +
    `<div class="list" style="margin-bottom:10px"><button class="row" id="wish">${ADMIN_ICON.inbound}<span class="l"><b>개인 주문</b><em>매장에 없는 약을 신청해요</em></span><strong>${going ? `${going}건` : ''}</strong></button>
      <button class="row" id="myrep">${ADMIN_ICON.report}<span class="l"><b>내 월 보고서</b><em>약값 비율, 한 달 사용액</em></span></button></div>`;
}
function bindWishCards() {
  $('#wish').onclick = () => go('wish'); $('#myrep').onclick = () => go('myrep');
  $$('[data-got]').forEach(b => b.onclick = async () => { const r = await act({ action: 'wishTake', wish: b.dataset.got }, b); if (r.ok) { render(); toast('확인했어요'); } });
}
function drawWish() {
  const l = [...myWishes()].reverse();
  $('#app').innerHTML = subTop('개인 주문') + `<p class="sub">매장에 두지 않는 약만 신청해 주세요. 택배가 도착하면 그 주의 내 정산에 들어가요.</p><button class="big" id="add" style="margin:14px 0 20px">신청하기</button>
    ${l.length ? `<div class="list">${l.map(w => `<${w.state === '신청' ? `button data-w="${esc(w.id)}"` : 'div'} class="row"><span class="l"><b>${esc(wishName(w))} <i>${w.n}개</i></b><em>${md(w.day)} 신청${w.memo ? ` · ${esc(w.memo)}` : ''}</em></span>${wishTag(w)}</${w.state === '신청' ? 'button' : 'div'}>`).join('')}</div>` : '<p class="sub empty">신청한 약이 없어요.</p>'}`;
  bindTop(); $('#add').onclick = askWish;
  $$('[data-w]').forEach(b => b.onclick = () => {
    const w = wishes().find(x => x.id === b.dataset.w);
    openSheet(`<h2>${esc(wishName(w))} ${w.n}개</h2><p class="sub">관리자가 아직 확인하지 않았어요.</p><div class="stack"><button class="big warn" id="del">신청 취소하기</button><button class="big soft" id="x">닫기</button></div>`);
    $('#x').onclick = closeSheet; $('#del').onclick = async e => { const r = await act({ action: 'wishCancel', wish: w.id }, e.target); closeSheet(); render(); if (r.ok) toast('신청을 취소했어요'); };
  });
}
function askWish() {
  openSheet(`<h2>어떤 약이 필요해요?</h2><p class="sub">브랜드와 호수로 찾아 주세요. 목록에 없으면 적은 이름 그대로 신청할 수 있어요.</p><label class="f"><input id="q" maxlength="60" autocomplete="off" placeholder="예: 밀본 7nb" aria-label="제품 이름이나 호수"></label><div id="res"></div><button class="big soft" id="x">닫기</button>`);
  $('#x').onclick = closeSheet; $('#q').focus();
  $('#q').oninput = () => {
    const q = $('#q').value.trim(), l = q ? search(q, products) : [];
    $('#res').innerHTML = l.slice(0, 20).map(p => `<button class="row" data-code="${esc(p.code)}"><b>${esc(longName(p))}</b><span>${p.count > 0 ? `매장에 ${p.count}개 있음` : esc(p.vol)}</span></button>`).join('') + (q ? `<button class="big tint" id="raw" style="margin:12px 0">목록에 없어요. “${esc(q)}” 신청</button>` : '');
    $$('#res [data-code]').forEach(b => b.onclick = () => askWishCount(products.find(p => p.code === b.dataset.code), ''));
    if ($('#raw')) $('#raw').onclick = () => askWishCount(null, q);
  };
}
function askWishCount(p, raw) {
  let n = 1; const id = newId();   // 다시 눌러도 한 번만 신청된다
  openSheet(`<h2>${esc(p ? longName(p) : raw)}</h2><p class="sub">${!p ? '브랜드, 호수, 용량을 모두 적었는지 봐 주세요. 가격은 관리자가 확인해요.' : `${p.price === null ? '가격 확인 중' : `한 개 ${won(p.price)}`}${p.count > 0 ? `<br><b>매장에 ${p.count}개 있어요. 꺼내기로 바로 가져갈 수 있어요.</b>` : ''}`}</p>
    <div class="row" id="cnt"></div><p class="fine">도착하면 정산에 자동으로 들어가요.</p><div class="stack" style="margin-top:16px"><button class="big" id="ok">신청하기</button><button class="big soft" id="x">다시 고르기</button></div>`);
  const paint = () => { $('#cnt').innerHTML = `<span class="l"><b>몇 개 필요해요?</b></span>${stepper('n', n)}`; bindStepper('#cnt', (k, v) => { n = Math.min(99, Math.max(1, v)); paint(); }); };
  paint(); $('#x').onclick = askWish;
  $('#ok').onclick = async e => { const r = await act({ action: 'wishAdd', id, n, ...(p ? { code: p.code } : { raw }) }, e.target); if (r.ok) { closeSheet(); render(); toast('신청했어요. 관리자가 확인하고 주문해요'); } };
}

/* ---------- 관리자: 매장 주문 ---------- */
let draft = store.get(slot('draft'), null) || { n: {}, off: [] };   // 아직 확정하지 않은 주문에서 손으로 고친 것
const saveDraft = () => store.set(slot('draft'), draft);
const clearDraft = () => { draft = { n: {}, off: [] }; store.del(slot('draft')); };
/** 매장을 옮기면 그 매장에서 하던 주문과 택배 확인을 꺼내 온다 */
function loadDrafts() { recv = store.get(slot('recv'), null); draft = store.get(slot('draft'), null) || { n: {}, off: [] }; }
/** 오고 있는 매장 몫. 쌤 개인 몫은 재고가 되지 않으니 뺀다 */
const coming = code => total(waiting().filter(o => o.code === code && !o.staff && o.src[0] !== 'W'), leftOf);
const lack = p => p.count === null || !p.base ? 0 : Math.max(0, p.base - Math.max(0, p.count) - coming(p.code));
const orderQty = p => draft.n[p.code] ?? lack(p);
const pickedWishes = () => newWishes().filter(w => w.code && !draft.off.includes(w.id));
function drawOrder() {
  const y = scrollY, w = newWishes(), rows = products.filter(p => lack(p) || draft.n[p.code] > 0), m = new Map(), unknown = products.filter(p => p.base > 0 && p.count === null && !p.absent).length;
  rows.forEach(p => { const k = p.brand || p.kind || '기타'; if (!m.has(k)) m.set(k, []); m.get(k).push(p); });
  const pick = rows.filter(p => orderQty(p) > 0), n = total(pick, orderQty) + total(pickedWishes(), x => x.n);
  $('#app').innerHTML = subTop('주문하기') + (w.length ? `<p class="sec">개인 주문 신청</p><div class="list">${w.map(x => `<button class="row" data-w="${esc(x.id)}"><span class="l"><b>${esc(wishName(x))} <i>${x.n}개</i></b><em>${esc(x.name)} · ${md(x.day)} 신청</em></span>${!x.code ? '<i class="tag red">제품 고르기</i>' : draft.off.includes(x.id) ? '<i class="tag">이번에 뺌</i>' : '<i class="tag green">같이 주문</i>'}</button>`).join('')}</div>` : '') +
    `<p class="sec">매장에 채울 것</p><p class="sub" style="margin:0 4px 12px">기준 재고보다 부족한 만큼 채워 두었어요. 수량은 고칠 수 있어요.${unknown ? `<br>아직 안 센 제품 ${unknown}종은 부족한지 알 수 없어 빠져 있어요.` : ''}</p>
    ${[...m].map(([g, l]) => `<p class="sec">${esc(g)}</p><div class="list">${l.map(p => `<div class="row"><span class="l"><b>${esc(longName(p))}</b><em>${p.count === null ? '아직 안 셈' : `${p.count}개 남음`}${p.base ? ` · 기준 ${p.base}개` : ''}${coming(p.code) ? ` · ${coming(p.code)}개 오는 중` : ''}</em></span>${stepper(p.code, orderQty(p))}</div>`).join('')}</div>`).join('') || '<p class="sub empty">부족한 제품이 없어요.</p>'}
    <button class="big soft" id="more" style="margin-top:12px">다른 제품 더 넣기</button><div class="dock"><button class="big" id="ok" ${n ? '' : 'disabled'}>${n ? `${n}개 주문 확정` : '주문할 것이 없어요'}</button></div>`;
  bindTop(); scrollTo(0, y);
  bindStepper('#app', (code, v) => { draft.n[code] = v; saveDraft(); document.activeElement?.blur?.(); drawOrder(); paintSync(); });
  $$('[data-w]').forEach(b => b.onclick = () => showWish(wishes().find(x => x.id === b.dataset.w)));
  $('#more').onclick = () => {
    openSheet(`<h2>제품 더 넣기</h2><label class="f"><input id="q" autocomplete="off" placeholder="예: 밀본 7nb" aria-label="제품 이름이나 호수"></label><div id="res"></div><button class="big soft" id="x">닫기</button>`);
    $('#x').onclick = closeSheet; $('#q').focus(); bindSearch(p => { draft.n[p.code] = orderQty(p) + 1; saveDraft(); closeSheet(); render(); toast(`${longName(p)} 넣었어요. 수량을 확인해 주세요`); });
  };
  $('#ok').onclick = () => sureOrder(pick);
}
function showWish(w) {
  const off = draft.off.includes(w.id);
  openSheet(`<h2>${esc(wishName(w))} ${w.n}개</h2><p class="sub">${esc(w.name)}님이 ${md(w.day)}에 신청했어요.${w.code ? '' : '<br>목록에 없는 이름이에요. 어떤 제품인지 먼저 골라 주세요.'}</p>
    <div class="stack">${w.code ? `<button class="big" id="tog">${off ? '이번 주문에 넣기' : '이번 주문에서 빼기'}</button>` : '<button class="big" id="pick">제품 고르기</button>'}<button class="big warn" id="no">주문하지 않기</button><button class="big soft" id="x">닫기</button></div>`);
  $('#x').onclick = closeSheet;
  if ($('#tog')) $('#tog').onclick = () => { draft.off = off ? draft.off.filter(x => x !== w.id) : [...draft.off, w.id]; saveDraft(); closeSheet(); render(); };
  if ($('#pick')) $('#pick').onclick = () => pickWish(w);
  $('#no').onclick = () => {
    openSheet(`<h2>주문하지 않을까요?</h2><p class="sub">${esc(w.name)}님 화면에 “주문 안 함”으로 보여요.</p><form><label class="f">이유 (안 적어도 돼요)<input id="why" maxlength="60" autocomplete="off" placeholder="예: 단종됐어요"></label><div class="stack"><button class="big warn">주문하지 않기</button><button type="button" class="big soft" id="x">닫기</button></div></form>`);
    $('#x').onclick = closeSheet; $('#sheet form').onsubmit = async e => { e.preventDefault(); const r = await act({ action: 'wishNo', wish: w.id, memo: $('#why').value }, $('#sheet .warn')); closeSheet(); render(); if (r.ok) toast('쌤에게 표시했어요'); };
  };
}
async function setWish(w, code, btn) {
  const r = await act({ action: 'wishPick', wish: w.id, code }, btn);
  closeSheet(); render(); if (r.ok) toast(`${nameOf(code)}, 같이 주문해요`);
}
function pickWish(w) {
  openSheet(`<h2>${esc(w.raw)}</h2><p class="sub">목록에서 찾아 골라 주세요. 없으면 새로 넣을 수 있어요.</p><label class="f"><input id="q" autocomplete="off" placeholder="제품 이름이나 호수" aria-label="제품 이름이나 호수"></label><div id="res"></div><div class="stack"><button class="big tint" id="new">목록에 없어요. 새로 넣기</button><button class="big soft" id="x">닫기</button></div>`);
  $('#x').onclick = closeSheet; $('#new').onclick = () => newProduct(w); $('#q').focus();
  bindSearch(p => setWish(w, p.code));
}
/** 목록에 없는 약을 새로 넣고 신청과 잇는다. 같은 제품이 둘이 되지 않게 비슷한 것을 먼저 보여 준다 */
function newProduct(w) {
  let kind = '염모제', sureNew = '';
  openSheet(`<h2>새 제품 넣기</h2><p class="sub">신청한 이름: ${esc(w.raw)}</p><form><div class="chips">${['염모제', '펌제', '산화제', '탈색제', '케어·기타', '스타일링', '판매품', '공용품'].map(k => `<button type="button" class="chip" data-kd="${k}">${k}</button>`).join('')}</div>
    <label class="f" style="margin-top:16px">브랜드<input id="br" maxlength="20" autocomplete="off" placeholder="예: 밀본"></label><label class="f">제품명이나 호수 (브랜드 빼고)<input id="nm" maxlength="40" autocomplete="off" value="${esc(w.raw)}"></label><label class="f">우리 매장 입고가 (원, 모르면 비워 두기)<input id="pr" inputmode="numeric" maxlength="8" autocomplete="off"></label>
    <div id="res"></div><p class="err" role="alert"></p><div class="stack"><button class="big">넣고 같이 주문하기</button><button type="button" class="big soft" id="x">닫기</button></div></form>`);
  const paint = () => $$('[data-kd]').forEach(b => b.setAttribute('aria-pressed', b.dataset.kd === kind));
  $$('[data-kd]').forEach(b => b.onclick = () => { kind = b.dataset.kd; paint(); }); paint(); $('#x').onclick = closeSheet;
  $('#sheet form').onsubmit = async e => {
    e.preventDefault();
    const brand = $('#br').value.trim(), nm = $('#nm').value.replace(/\s+/g, ' ').trim(), pr = $('#pr').value.replace(/[,\s]/g, ''), err = t => { $('#sheet .err').textContent = t; }, btn = $('#sheet form .stack .big');
    if (!brand || !nm) return err('브랜드와 제품명을 넣어 주세요.');
    if (!/^\d{0,8}$/.test(pr)) return err('가격은 숫자로만 넣어 주세요.');
    const same = alike(nm, { brand }), key = brand + '|' + nm;
    if (same.length && sureNew !== key) {
      sureNew = key; err('비슷한 제품이 있어요. 같은 것이면 골라 주세요. 아니면 아래 버튼을 한 번 더 눌러 주세요.');
      $('#res').innerHTML = same.slice(0, 6).map(p => `<button type="button" class="row" data-code="${esc(p.code)}"><b>${esc(longName(p))}</b><span>고르기</span></button>`).join('');
      return $$('#res [data-code]').forEach(b => b.onclick = () => setWish(w, b.dataset.code));
    }
    // 이름에 브랜드가 안 보이는 종류는 이름 앞에 브랜드를 붙인다
    const name = ['염모제', '산화제', '공용품', ...GOODS].includes(kind) || nm.startsWith(brand) ? nm : `${brand} ${nm}`;
    const r = await act({ action: 'add', kind, brand, line: kind === '염모제' ? '' : GOODS.includes(kind) ? '기타' : kind, name }, btn); if (!r.ok) return;
    if (pr) await act({ action: 'priceSet', items: [{ code: r.code, price: Number(pr) }] }, btn);
    await setWish(w, r.code, btn);
  };
}
function sureOrder(pick) {
  const ws = pickedWishes(), items = pick.map(p => ({ code: p.code, n: orderQty(p) })), m = new Map();
  [...items, ...ws].forEach(x => { const p = products.find(y => y.code === x.code), k = p.brand || p.kind || '기타'; m.set(k, (m.get(k) || 0) + x.n); });
  openSheet(`<h2>이대로 주문할까요?</h2><p class="sub">확정하면 거래처에 보낼 문구가 나와요. 앱이 거래처에 직접 보내지는 않아요.</p>${[...m].map(([g, n]) => `<div class="row"><span class="l"><b>${esc(g)}</b></span><strong>${n}개</strong></div>`).join('')}
    ${ws.length ? `<p class="fine">개인 주문 ${ws.length}건이 들어 있어요.</p>` : ''}<div class="stack" style="margin-top:16px"><button class="big" id="yes">주문 확정</button><button class="big soft" id="x">더 고치기</button></div>`);
  $('#x').onclick = closeSheet;
  $('#yes').onclick = async e => {
    draft.id ??= newId(); saveDraft();   // 연결이 끊겨 다시 눌러도 한 번만 주문된다
    const id = draft.id, r = await act({ action: 'orderMake', id, items, wishes: ws.map(w => w.id) }, e.target);
    if (r.ok) { clearDraft(); closeSheet(); render(); showSend('A' + id); } else if (r.error !== 'SERVER') { delete draft.id; saveDraft(); closeSheet(); render(); }
  };
}
/** 거래처에 보낼 문구. 쌤 이름은 넣지 않고 같은 제품은 합친다 */
function orderText(list) {
  const m = new Map(); list.forEach(o => { const p = products.find(x => x.code === o.code), k = fullName(o) + (p?.vol ? ` (${p.vol})` : ''); m.set(k, (m.get(k) || 0) + o.n); });
  return `안녕하세요, 해피니언 ${shopName()}입니다.\n아래 제품 주문 부탁드립니다.\n\n${[...m].map(([k, n]) => `- ${k}: ${n}개`).join('\n')}\n\n감사합니다.`;
}
function showSend(src, group) {
  const m = new Map(); ordersNow().filter(o => o.src === src && o.state !== '취소' && (!group || o.group === group)).forEach(o => { if (!m.has(o.group)) m.set(o.group, []); m.get(o.group).push(o); });
  if (!m.size) return closeSheet();
  openSheet(`<h2>거래처에 보내 주세요</h2><p class="sub">브랜드별로 복사해서 카톡에 붙여 넣으면 돼요. 나중에 주문과 입고에서 다시 볼 수 있어요.</p>
    ${[...m].map(([g, l]) => `<p class="gap">${esc(g)} ${total(l, o => o.n)}개</p><p class="sub ordertext">${esc(orderText(l)).replace(/\n/g, '<br>')}</p><button class="big tint" data-copy="${esc(g)}">${esc(g)} 문구 복사</button>`).join('')}<div class="stack" style="margin-top:16px"><button class="big soft" id="x">닫기</button></div>`);
  $('#x').onclick = closeSheet;
  $$('[data-copy]').forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(orderText(m.get(b.dataset.copy))); b.textContent = '복사했어요'; toast('복사했어요. 거래처에 붙여 넣어 주세요'); } catch { toast('복사하지 못했어요. 글자를 길게 눌러 복사해 주세요'); } });
}

/* ---------- 기준 재고 ---------- */
let baseF = 'all', baseQ = '', baseEdit = new Map();
function drawBases() {
  const none = products.filter(p => !p.base).length, ro = me().readonly;
  $('#app').innerHTML = subTop('기준 재고') + `<p class="sub">매장에 늘 둘 개수예요. 이보다 적으면 주문하기에 부족한 만큼 나와요. 두지 않을 제품은 비워 두세요.</p>
    <div class="find"><label class="f"><input id="q" type="search" autocomplete="off" placeholder="제품 이름이나 호수" aria-label="제품 찾기" value="${esc(baseQ)}"></label>
    <div class="seg three">${[['all', '전체', products.length], ['set', '정함', products.length - none], ['none', '안 정함', none]].map(([k, t, n]) => `<button data-f="${k}" aria-pressed="${k === baseF}">${t}<i>${n}</i></button>`).join('')}</div></div><div id="list"></div>${ro ? '' : '<div class="dock"><button class="big" id="save"></button></div>'}`;
  bindTop();
  const paint = () => { if (!ro) { $('#save').disabled = !baseEdit.size; $('#save').textContent = baseEdit.size ? `${baseEdit.size}개 저장하기` : '저장하기'; } };
  const show = () => {
    const m = new Map(); search(baseQ, products).filter(p => baseF === 'all' || (baseF === 'set') === p.base > 0).forEach(p => { const k = lineKey(p); if (!m.has(k)) m.set(k, []); m.get(k).push(p); });
    $('#list').innerHTML = [...m].map(([k, l]) => `<p class="sec">${esc(k)}</p><div class="list">${l.map(p => `<label class="row pr"><span class="l"><b>${esc(full(p))}</b><em>${p.count === null ? '아직 안 셈' : `지금 ${p.count}개`}</em></span>${ro ? `<strong>${p.base || '없음'}</strong>` : `<input inputmode="numeric" maxlength="4" autocomplete="off" placeholder="0" data-c="${esc(p.code)}" aria-label="${esc(longName(p))} 기준 재고" value="${esc(baseEdit.get(p.code) ?? (p.base || ''))}"><span>개</span>`}</label>`).join('')}</div>`).join('') || '<p class="sub empty">해당하는 제품이 없어요.</p>';
    $$('#list input').forEach(x => x.oninput = () => { const v = x.value.trim(), old = products.find(p => p.code === x.dataset.c)?.base || ''; if (v === String(old)) baseEdit.delete(x.dataset.c); else baseEdit.set(x.dataset.c, v); x.classList.toggle('bad', !/^\d{0,4}$/.test(v)); paint(); });
  };
  $('#q').oninput = e => { baseQ = e.target.value; show(); };
  $$('[data-f]').forEach(b => b.onclick = () => { baseF = b.dataset.f; $$('[data-f]').forEach(x => x.setAttribute('aria-pressed', x === b)); show(); });
  if (!ro) $('#save').onclick = async e => {
    if ([...baseEdit.values()].some(v => !/^\d{0,4}$/.test(v))) return toast('개수는 숫자로만 넣어 주세요');
    const items = [...baseEdit].map(([code, v]) => ({ code, base: Number(v || 0) })), r = await act({ action: 'baseSet', items }, e.target);
    if (r.ok) { baseEdit.clear(); render(); toast(`${items.length}개 저장했어요`); }
  };
  show(); paint();
}
