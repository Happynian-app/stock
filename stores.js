'use strict';
/* 여러 매장: 매장마다 다른 입고가, 매장 모아보기, 묶음과 관리자 정하기 */

/* ---------- 입고가 ---------- */
let priceF = 'none', priceQ = '', priceEdit = new Map();   // 고쳤지만 아직 저장하지 않은 가격
function drawPrices() {
  const none = products.filter(p => p.price === null).length, ro = me().readonly;
  if (!none && priceF === 'none') priceF = 'all';
  $('#app').innerHTML = subTop('입고가') + `<p class="sub">${esc(shopName())}에만 적용돼요. 이미 꺼낸 기록의 금액은 바뀌지 않아요.</p>
    <div class="find"><label class="f"><input id="q" type="search" autocomplete="off" placeholder="제품 이름이나 호수" aria-label="제품 찾기" value="${esc(priceQ)}"></label>
    <div class="seg">${[['none', '가격 없음', none], ['all', '전체', products.length]].map(([k, t, n]) => `<button data-f="${k}" aria-pressed="${k === priceF}">${t}<i>${n}</i></button>`).join('')}</div></div>
    ${me().top && data.shop !== 'flagship' && none ? '<button class="big tint" id="copy">빈 곳에 플래그십 입고가 넣기</button>' : ''}<div id="list"></div>${ro ? '' : '<div class="dock"><button class="big" id="save"></button></div>'}`;
  bindTop();
  const paint = () => { if (!ro) { $('#save').disabled = !priceEdit.size; $('#save').textContent = priceEdit.size ? `${priceEdit.size}개 저장하기` : '저장하기'; } };
  const show = () => {
    const m = new Map();
    search(priceQ, products).filter(p => priceF === 'all' || p.price === null).forEach(p => { const k = lineKey(p); if (!m.has(k)) m.set(k, []); m.get(k).push(p); });
    $('#list').innerHTML = [...m].map(([k, l]) => `<p class="sec">${esc(k)}</p><div class="list">${l.map(p => `<label class="row pr"><span class="l"><b>${esc(full(p))}</b>${p.vol ? `<em>${esc(p.vol)}</em>` : ''}</span>${ro ? `<strong>${p.price === null ? '없음' : won(p.price)}</strong>`
      : `<input inputmode="numeric" maxlength="10" autocomplete="off" placeholder="없음" data-c="${esc(p.code)}" aria-label="${esc(longName(p))} 입고가" value="${priceEdit.get(p.code) ?? p.price ?? ''}"><span>원</span>`}</label>`).join('')}</div>`).join('') || '<p class="sub empty">해당하는 제품이 없어요.</p>';
    $$('#list input').forEach(x => x.oninput = () => {
      const v = x.value.replace(/[,\s]/g, ''), old = products.find(p => p.code === x.dataset.c)?.price;
      if (v === String(old ?? '')) priceEdit.delete(x.dataset.c); else priceEdit.set(x.dataset.c, v);
      x.classList.toggle('bad', !/^\d{0,8}$/.test(v)); paint();
    });
  };
  $('#q').oninput = e => { priceQ = e.target.value; show(); };
  $$('[data-f]').forEach(b => b.onclick = () => { priceF = b.dataset.f; $$('[data-f]').forEach(x => x.setAttribute('aria-pressed', x === b)); show(); });
  if ($('#copy')) $('#copy').onclick = e => sure(e.target, `정말 넣을까요? ${shopName()} 관리자에게도 보여요`, async () => { const r = await act({ action: 'priceCopy' }, e.target); if (r.ok) { render(); toast(r.n ? `${r.n}개 넣었어요` : '넣을 가격이 없어요'); } });
  if (!ro) $('#save').onclick = async e => {
    if ([...priceEdit.values()].some(v => !/^\d{0,8}$/.test(v))) return toast('가격은 숫자로만 넣어 주세요');
    const items = [...priceEdit].map(([code, v]) => ({ code, price: v === '' ? null : Number(v) })), r = await act({ action: 'priceSet', items }, e.target);
    if (r.ok) { priceEdit.clear(); render(); toast(`${items.length}개 저장했어요`); }
  };
  show(); paint();
}

/* ---------- 다른 매장 들여다보기 ---------- */
async function enterStore(slug) {
  if (queue.length) return toast('아직 저장 중인 것이 있어요. 잠시 후 다시 해 주세요');
  if (hq?.stores.find(s => s.slug === slug)?.home) return history.back();
  view = slug; data.tag = ''; priceEdit.clear(); baseEdit.clear();
  let r; try { r = await load(); } catch { r = { ok: false }; }
  if (view !== slug) return;
  if (!r.ok || data.shop !== slug) { if (data) homeData(); return toast(MSG[r.error] || '불러오지 못했어요. 인터넷을 확인해 주세요'); }
  history.pushState({ s: 'view' }, ''); billWeek = ''; stockQ = ''; loadDrafts(); screen = 'admin'; render(); scrollTo(0, 0);
}
/** 우리 매장으로 돌아온다. 저장해 둔 것을 먼저 보여 주고 새로 받는다 */
function homeData() { view = ''; priceEdit.clear(); baseEdit.clear(); billWeek = ''; stockQ = ''; const d = store.get('data', null); if (d) { d.tag = ''; setData(d); } loadDrafts(); }
function leaveStore() { homeData(); screen = 'hq'; closeSheet(); render(); scrollTo(0, 0); refresh(); }

/* ---------- 쌤 화면 그대로 보기 (최고 관리자) ---------- */
let peekBack = null;
function askPeek() {
  const l = data.staff.filter(s => !s.admin);
  openSheet(`<h2>누구 화면을 볼까요?</h2><p class="sub">그 쌤이 보는 화면이 그대로 나와요. 보기만 되고 저장은 안 돼요.</p>${l.map(s => `<button class="row" data-p="${esc(s.id)}">${face(s.id, s.name)}<b>${esc(s.name)}</b><span>${esc(s.job || '')}</span></button>`).join('') || '<p class="sub empty">관리자가 아닌 직원이 없어요.</p>'}<div class="stack" style="margin-top:16px"><button class="big soft" id="x">닫기</button></div>`);
  $('#x').onclick = closeSheet;
  $$('#sheet [data-p]').forEach(b => b.onclick = () => enterPeek(b.dataset.p));
}
async function enterPeek(id) {
  if (queue.length) return toast('아직 저장 중인 것이 있어요. 잠시 후 다시 해 주세요');
  $$('#sheet [data-p]').forEach(b => { b.disabled = true; });
  peekBack = { data, view, basket }; peek = id; view = ''; basket = [];
  let r; try { r = await load(); } catch { r = { ok: false }; }
  if (peek !== id) return;
  if (!r.ok || me().id !== id) { endPeek(); closeSheet(); render(); return toast(MSG[r.error] || '불러오지 못했어요. 인터넷을 확인해 주세요'); }
  history.pushState({ s: 'peek' }, ''); screen = 'home'; closeSheet(); render(); scrollTo(0, 0);
}
function endPeek() { const b = peekBack; peek = ''; peekBack = null; if (!b) return; view = b.view; basket = b.basket; b.data.tag = ''; setData(b.data); }
function leavePeek() { stopCam(); endPeek(); screen = 'admin'; closeSheet(); render(); scrollTo(0, 0); refresh(); }

/* ---------- 매장 모아보기 ---------- */
let hq = null;
async function loadHq() { const r = await call({ action: 'hq' }); if (r.ok) hq = r; return r; }
/** 묶음, 매장, 관리자를 바꾼다 */
async function hqAct(job, btn, msg) { const r = await act({ ...job, view: '' }, btn); if (r.ok) { try { await loadHq(); } catch { offline = true; } if (screen === 'hq') drawHq(); if (msg) toast(msg); } return r; }
function drawHq() {
  $('#app').innerHTML = subTop('매장 모아보기') + (hq ? '' : '<p class="sub empty">불러오는 중이에요.</p>');
  bindTop(); paintSync();
  if (!hq) { loadHq().then(r => { if (screen !== 'hq') return; if (r.ok) drawHq(); else $('#app .empty').textContent = MSG[r.error] || MSG.SERVER; }).catch(() => { if (screen === 'hq' && $('#app .empty')) $('#app .empty').textContent = '연결하지 못했어요. 위의 상태를 눌러 다시 해 주세요.'; }); return; }
  const top = me().top, sum = f => hq.stores.reduce((n, s) => n + s[f], 0);
  const row = s => `<button class="row" data-v="${esc(s.slug)}"><span class="l"><b>${esc(s.name)}${s.home ? ' <i>우리 매장</i>' : ''}</b><em>${s.counted ? `품절 ${s.out} · 부족 ${s.low}` : '아직 재고를 안 셌어요'}${s.todo ? ` · <u>확인할 것 ${s.todo}건</u>` : ''}${s.late ? `<br>지난 주 입금 전 ${won(s.late)}` : ''}</em></span><strong>${won(s.due)}</strong></button>`;
  const part = (g, l) => `<div class="sec gh"><span>${esc(g ? g.name : hq.groups.length ? '묶음 없음' : '모든 매장')}${g ? `<em>${g.names.length ? `관리자 ${esc(g.names.join(', '))}` : '관리자 없음'}</em>` : ''}</span>${g && top ? `<button class="link" data-g="${g.id}">묶음 설정</button>` : ''}</div>
    ${l.length || g?.asks.length ? `<div class="list">${l.map(row).join('')}${g ? g.asks.map(a => `<button class="row" data-wait="${esc(a.slug)}" data-g2="${g.id}"><span class="l"><b>${esc(a.name)}</b><em>${md(a.day)}에 요청했어요</em></span><i class="tag ${a.state === '거절' ? 'red' : 'amber'}">${a.state === '거절' ? '거절함' : '승인 기다리는 중'}</i></button>`).join('') : ''}</div>` : '<p class="sub">아직 매장이 없어요.</p>'}
    ${g && !top ? `<button class="big tint" data-ask="${g.id}" style="margin-top:12px">매장에 묶음 요청 보내기</button>` : ''}`;
  const rest = hq.stores.filter(s => !hq.groups.some(g => g.id === s.grp));
  $('#app').insertAdjacentHTML('beforeend', `<div class="hero"><p class="sub">매장 ${hq.stores.length}곳, 이번 주 받을 금액</p><p class="num">${won(sum('due'))}</p>${sum('late') ? `<p class="sub">지난 주 입금 전 ${won(sum('late'))}</p>` : ''}</div>
    ${hq.groups.map(g => part(g, hq.stores.filter(s => s.grp === g.id))).join('')}${rest.length ? part(null, rest) : ''}
    ${top ? '<div class="stack" style="margin-top:28px"><button class="big soft" id="addS">매장 추가</button><button class="big soft" id="addG">묶음 만들기</button><button class="big soft" id="tops">최고 관리자</button></div>' : '<p class="fine">다른 매장은 보기만 할 수 있어요.</p>'}`);
  $$('[data-ask]').forEach(b => b.onclick = () => askJoin(+b.dataset.ask));
  $$('[data-wait]').forEach(b => b.onclick = () => showAsk(+b.dataset.g2, b.dataset.wait));
  $$('[data-v]').forEach(b => b.onclick = () => { b.disabled = true; enterStore(b.dataset.v).finally(() => { b.disabled = false; }); });
  $$('[data-g]').forEach(b => b.onclick = () => showGroup(+b.dataset.g));
  if (!top) return;
  $('#addS').onclick = askStore; $('#tops').onclick = showTops;
  $('#addG').onclick = () => askName('묶음 만들기', '예: 서울, 김대표님 매장', '', async (name, b) => { const r = await hqAct({ action: 'hqGrpAdd', name }, b); if (r.ok) showGroup(r.grp); });
}
/** 묶음 관리자: 요청 보낼 매장을 고른다. 그 매장 관리자가 승인해야 볼 수 있다 */
function askJoin(id) {
  const g = hq.groups.find(x => x.id === id), wait = g.asks.filter(a => a.state === '대기').map(a => a.slug), l = hq.free.filter(s => !wait.includes(s.slug));
  let on = [];
  openSheet(`<h2>어느 매장에 요청할까요?</h2><p class="sub">그 매장 관리자가 승인하면 ${esc(g.name)} 묶음에 들어와요. 이미 묶음에 있는 매장은 나오지 않아요.</p>
    ${l.length ? `<div class="chips">${l.map(s => `<button class="chip" data-s="${esc(s.slug)}" aria-pressed="false">${esc(s.name)}</button>`).join('')}</div>` : '<p class="sub">요청할 수 있는 매장이 없어요.</p>'}
    <div class="stack" style="margin-top:20px">${l.length ? '<button class="big" id="ok" disabled>요청 보내기</button>' : ''}<button class="big soft" id="x">닫기</button></div>`);
  $('#x').onclick = closeSheet;
  $$('#sheet [data-s]').forEach(b => b.onclick = () => {
    const s = b.dataset.s, had = on.includes(s);
    on = had ? on.filter(x => x !== s) : [...on, s];
    b.setAttribute('aria-pressed', !had); $('#ok').disabled = !on.length; $('#ok').textContent = on.length ? `${on.length}곳에 요청 보내기` : '요청 보내기';
  });
  if (l.length) $('#ok').onclick = async e => {
    const picked = on; let n = 0, j = 0;
    for (const s of picked) { const r = await hqAct({ action: 'grpAsk', grp: id, shop: s }, e.target); if (!r.ok) break; n++; if (r.joined) j++; }
    if (!n) return;
    closeSheet(); if (n === picked.length) toast(n === j ? '묶음에 넣었어요' : `${n - j}곳에 요청을 보냈어요`);
  };
}
function showAsk(id, slug) {
  const g = hq.groups.find(x => x.id === id), a = g?.asks.find(x => x.slug === slug); if (!a) return closeSheet();
  const no = a.state === '거절', top = me().top;
  openSheet(`<h2>${esc(a.name)}</h2><p class="sub">${no ? '매장 관리자가 거절했어요. 이야기를 나눈 뒤 다시 요청해 주세요.' : '매장 관리자의 <b>관리 → 확인할 것</b>에 요청이 떠 있어요. 앱 알림은 가지 않으니 직접 알려 주세요.'}</p>
    <div class="stack">${top ? '' : `${no ? '<button class="big" id="re">다시 요청하기</button>' : ''}<button class="big warn" id="del">${no ? '목록에서 지우기' : '요청 취소하기'}</button>`}<button class="big soft" id="x">닫기</button></div>`);
  $('#x').onclick = closeSheet;
  const run = async (action, b, m) => { const r = await hqAct({ action, grp: id, shop: slug }, b, m); if (r.ok) closeSheet(); };
  if ($('#re')) $('#re').onclick = e => run('grpAsk', e.target, '다시 요청했어요');
  if ($('#del')) $('#del').onclick = e => run('grpAskCancel', e.target, no ? '지웠어요' : '요청을 취소했어요');
}

/* ---------- 받은 요청 (매장 관리자) ---------- */
const askCard = a => `<div class="card"><b>${esc(a.name)} 묶음에서 요청이 왔어요</b><p class="sub">${md(a.day)} ${esc(a.store)} ${esc(a.by)}님<br>승인하면 이 묶음의 관리자가 우리 매장의 재고, 입고가, 직원 이름, 꺼낸 기록, 정산 금액을 볼 수 있어요. 고치지는 못하고, 나중에 묶음에서 나갈 수 있어요.${data.group ? `<br><b>지금은 ${esc(data.group.name)} 묶음에 있어요. 먼저 나가야 승인할 수 있어요.</b>` : ''}</p>
  <div class="two"><button class="big soft" data-gn="${a.grp}">거절</button><button class="big" data-gy="${a.grp}" ${data.group ? 'disabled' : ''}>승인</button></div></div>`;
function bindAsks() {
  const say = async (grp, yes, b) => {
    const r = await act({ action: 'grpAnswer', grp, yes }, b);
    if (r.error === 'NOT_FOUND') await load().catch(() => {});
    if (r.ok || r.error === 'NOT_FOUND') render();
    if (r.ok) toast(yes ? '승인했어요. 관리에서 언제든 나갈 수 있어요' : '거절했어요');
  };
  $$('[data-gy]').forEach(b => b.onclick = () => say(+b.dataset.gy, true, b));
  $$('[data-gn]').forEach(b => b.onclick = () => say(+b.dataset.gn, false, b));
}
function showMyGroup() {
  const g = data.group; if (!g) return closeSheet();
  openSheet(`<h2>${esc(g.name)} 묶음</h2><p class="sub">${g.names.length ? `${esc(g.names.join(', '))}님이` : '묶음 관리자가 정해지면'} ${esc(shopName())}의 재고, 입고가, 꺼낸 기록, 정산을 볼 수 있어요. 고치지는 못해요.</p>
    <div class="stack">${view ? '' : '<button class="big warn" id="out">묶음에서 나가기</button>'}<button class="big soft" id="x">닫기</button></div>`);
  $('#x').onclick = closeSheet;
  if ($('#out')) $('#out').onclick = e => sure(e.target, '정말 나갈까요? 묶음 관리자가 더 못 봐요', async () => { const r = await act({ action: 'grpLeave', grp: g.id }, e.target); if (r.ok) { closeSheet(); render(); toast('묶음에서 나왔어요'); } });
}
function askName(title, hint, now, fn) {
  openSheet(`<h2>${esc(title)}</h2><form style="margin-top:14px"><label class="f">이름 (${esc(hint)})<input id="nm" maxlength="20" autocomplete="off" value="${esc(now)}"></label><p class="err" role="alert"></p><div class="stack"><button class="big">저장하기</button><button type="button" class="big soft" id="x">닫기</button></div></form>`);
  $('#nm').focus(); $('#x').onclick = closeSheet;
  $('#sheet form').onsubmit = e => { e.preventDefault(); const v = $('#nm').value.trim(); if (!v) { $('#sheet .err').textContent = '이름을 넣어 주세요.'; return; } fn(v, $('#sheet .big')); };
}
function showGroup(id) {
  const g = hq.groups.find(x => x.id === id); if (!g) return closeSheet();
  openSheet(`<h2>${esc(g.name)}</h2><p class="sub">묶음 관리자는 이 묶음의 매장을 모두 볼 수 있어요. 고치지는 못해요.</p>
    <p class="gap">묶음에 넣을 매장</p><div class="chips">${hq.stores.map(s => { const o = s.grp && s.grp !== id && hq.groups.find(x => x.id === s.grp); return `<button class="chip" data-s="${esc(s.slug)}" aria-pressed="${s.grp === id}">${esc(s.name)}${o ? `<em>${esc(o.name)}</em>` : ''}</button>`; }).join('')}</div>
    <p class="gap">묶음 관리자</p>${g.managers.map(m => { const p = hq.people.find(x => x.id === m); return p ? `<div class="row"><span class="l"><b>${esc(p.name)}</b><em>${esc(p.store)}</em></span><button class="link" data-off="${p.id}">빼기</button></div>` : ''; }).join('') || '<p class="sub">아직 없어요.</p>'}
    <button class="link" id="add">관리자 추가</button>
    <div class="stack" style="margin-top:20px"><button class="big soft" id="ren">이름 바꾸기</button><button class="big warn" id="del">묶음 없애기</button><button class="big soft" id="x">닫기</button></div>`);
  $('#x').onclick = closeSheet;
  const again = async (job, b) => { const r = await hqAct(job, b); if (r.ok) showGroup(id); };
  $$('#sheet [data-s]').forEach(b => b.onclick = () => { const on = b.getAttribute('aria-pressed') !== 'true'; $$('#sheet [data-s]').forEach(x => { x.disabled = true; }); again({ action: 'hqStoreGrp', shop: b.dataset.s, grp: on ? id : null }).finally(() => $$('#sheet [data-s]').forEach(x => { x.disabled = false; })); });
  $$('#sheet [data-off]').forEach(b => b.onclick = () => again({ action: 'hqManager', grp: id, staff: b.dataset.off, on: false }, b));
  $('#add').onclick = () => pickPerson('묶음 관리자', `${g.name} 묶음의 매장을 모두 볼 수 있게 돼요.`, p => !g.managers.includes(p.id) && !p.top, p => again({ action: 'hqManager', grp: id, staff: p.id, on: true }), () => showGroup(id));
  $('#ren').onclick = () => askName('묶음 이름 바꾸기', '예: 서울', g.name, async (name, b) => { const r = await hqAct({ action: 'hqGrpName', grp: id, name }, b); if (r.ok) showGroup(id); });
  $('#del').onclick = e => sure(e.target, '정말 없앨까요? 매장과 기록은 그대로예요', async () => { const r = await hqAct({ action: 'hqGrpDel', grp: id }, e.target, '묶음을 없앴어요'); if (r.ok) closeSheet(); });
}
/** 매장별로 사람을 보여 주고 고른다. 첫 로그인을 마친 사람만 고를 수 있다 */
function pickPerson(title, hint, ok, fn, back) {
  const l = hq.people.filter(ok), m = new Map(); l.filter(p => p.joined).forEach(p => { if (!m.has(p.store)) m.set(p.store, []); m.get(p.store).push(p); });
  openSheet(`<h2>${esc(title)}</h2><p class="sub">${esc(hint)}${l.some(p => !p.joined) ? ' 아직 로그인한 적 없는 분은 여기에 나오지 않아요.' : ''}</p>
    ${[...m].map(([s, a]) => `<p class="gap">${esc(s)}</p><div class="chips">${a.map(p => `<button class="chip" data-p="${p.id}">${esc(p.name)}${p.admin ? '<em>매장 관리자</em>' : ''}</button>`).join('')}</div>`).join('') || '<p class="sub">고를 수 있는 사람이 없어요.</p>'}
    <div class="stack" style="margin-top:20px"><button class="big soft" id="x">뒤로</button></div>`);
  $('#x').onclick = back;
  $$('#sheet [data-p]').forEach(b => b.onclick = () => { $$('#sheet [data-p]').forEach(x => { x.disabled = true; }); Promise.resolve(fn(l.find(p => p.id === b.dataset.p))).finally(() => $$('#sheet [data-p]').forEach(x => { x.disabled = false; })); });
}
function showTops() {
  const l = hq.people.filter(p => p.top);
  openSheet(`<h2>최고 관리자</h2><p class="sub">모든 매장을 보고, 가격과 직원과 정산을 고칠 수 있어요. 비밀번호를 잊을 때를 대비해 두 명을 권해요.</p>
    ${l.map(p => `<div class="row"><span class="l"><b>${esc(p.name)}</b><em>${esc(p.store)}</em></span>${p.id === me().id ? '<span>나</span>' : `<button class="link" data-off="${p.id}">빼기</button>`}</div>`).join('')}
    <button class="link" id="add">최고 관리자 추가</button><div class="stack" style="margin-top:20px"><button class="big soft" id="x">닫기</button></div>`);
  $('#x').onclick = closeSheet;
  const set = async (staff, on, b) => { const r = await hqAct({ action: 'hqTop', staff, on }, b); if (r.ok) showTops(); };
  $$('#sheet [data-off]').forEach(b => b.onclick = () => sure(b, '정말 빼기', () => set(b.dataset.off, false, b)));
  $('#add').onclick = () => pickPerson('최고 관리자 추가', '모든 매장을 보고 고칠 수 있게 돼요.', p => !p.top, p => set(p.id, true), showTops);
}
const invite = (name, slug, who, code) => `${BRAND} 앱이에요.\n매장: ${name}\n${location.origin}${location.pathname}${slug === HOME ? '' : `?shop=${slug}`}\n이름: ${who}\n첫 로그인 코드: ${code}\n아이폰은 사파리, 안드로이드는 크롬으로 열어 주세요.`;
async function copyText(t) { try { await navigator.clipboard.writeText(t); toast('복사했어요. 본인에게만 보내 주세요'); } catch { toast('복사하지 못했어요. 코드를 직접 알려 주세요'); } }
function askStore() {
  openSheet(`<h2>매장 추가</h2><p class="sub">제품과 바코드는 그대로 같이 써요. 재고, 직원, 정산, 입고가는 매장마다 따로예요.</p><form>
    <label class="f">매장 이름<input id="nm" maxlength="20" autocomplete="off" placeholder="예: 강남점"></label>
    <label class="f">주소에 쓸 영문 이름 (나중에 못 바꿔요)<input id="sl" maxlength="30" autocomplete="off" autocapitalize="none" placeholder="예: gangnam"></label>
    <label class="f">첫 관리자 이름<input id="ad" maxlength="20" autocomplete="off"></label>
    ${hq.groups.length ? `<p class="gap">묶음</p><div class="chips" style="margin-bottom:18px">${hq.groups.map(g => `<button type="button" class="chip" data-g="${g.id}" aria-pressed="false">${esc(g.name)}</button>`).join('')}</div>` : ''}
    <label class="check"><input type="checkbox" id="cp"><span>플래그십 입고가로 시작하기<br><small class="sub">그 매장 관리자에게도 플래그십 가격이 보여요. 끄면 가격이 비어 있어요.</small></span></label>
    <p class="err" role="alert"></p><div class="stack"><button class="big">추가하기</button><button type="button" class="big soft" id="x">닫기</button></div></form>`);
  let grp = null;
  $('#nm').focus(); $('#x').onclick = closeSheet;
  $$('#sheet [data-g]').forEach(b => b.onclick = () => { grp = grp === +b.dataset.g ? null : +b.dataset.g; $$('#sheet [data-g]').forEach(x => x.setAttribute('aria-pressed', +x.dataset.g === grp)); });
  $('#sheet form').onsubmit = async e => {
    e.preventDefault();
    const name = $('#nm').value.trim(), slug = $('#sl').value.trim().toLowerCase(), admin = $('#ad').value.trim(), bad = m => { $('#sheet .err').textContent = m; };
    if (!name || !admin) return bad('매장 이름과 관리자 이름을 넣어 주세요.');
    if (!/^[a-z0-9][a-z0-9-]{1,29}$/.test(slug)) return bad('영문 이름은 영어 소문자, 숫자, - 로 2자 이상 넣어 주세요.');
    const r = await hqAct({ action: 'hqStoreAdd', name, shop: slug, admin, grp, prices: $('#cp').checked }, $('#sheet form .big'));
    if (!r.ok) return bad(MSG[r.error] || MSG.SERVER);
    openSheet(`<h2>${esc(name)}, 열었어요</h2><p class="sub">${esc(admin)}님에게 아래 안내를 보내 주세요.</p><div class="card"><p class="sub">첫 로그인 코드</p><p class="codebig">${esc(r.code)}</p><button class="link" id="cpy">안내 문구 복사</button></div>
      <div class="stack" style="margin-top:16px"><button class="big soft" id="x">닫기</button></div>`);
    $('#x').onclick = closeSheet; $('#cpy').onclick = () => copyText(invite(name, slug, admin, r.code));
  };
}
