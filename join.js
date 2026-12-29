'use strict';
/* 초대 링크로 가입: 직원이 직접 신청하고 매장 관리자가 승인한다 */

/* ---------- 가입하는 사람 ---------- */
const kakao = /KAKAOTALK/i.test(navigator.userAgent);
const kakaoTip = () => kakao ? `<div class="card tip"><b>카카오톡 안에서 열렸어요</b><p class="sub">바코드 카메라가 안 켜질 수 있어요. 사파리나 크롬으로 열어 주세요.</p><button type="button" class="big tint" id="outside">다른 브라우저로 열기</button><p class="fine">안 열리면 화면의 공유나 더보기 버튼에서 “다른 브라우저로 열기”를 눌러 주세요.</p></div>` : '';
function bindKakao() { if ($('#outside')) $('#outside').onclick = () => { const i = store.get('join', ''); location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(i ? joinUrl(shop(), i) : location.href); }; }
const joinUrl = (slug, inv) => `${location.origin}${location.pathname}?shop=${slug}&join=${inv}`;
async function drawJoin() {
  screen = 'join'; $('#app').className = ''; $('#tabs').hidden = true;
  $('#app').innerHTML = '<div class="login"><h1>불러오는 중</h1></div>';
  let r; try { r = await call({ action: 'joinInfo', invite: store.get('join', '') }); } catch { r = { error: 'NET' }; }
  if (screen !== 'join') return;
  if (!r.ok) {
    $('#app').innerHTML = `<div class="login"><h1>${r.error === 'NO_INVITE' ? '이 초대 링크는<br>쓸 수 없어요' : '연결하지 못했어요'}</h1><p class="sub">${r.error === 'NO_INVITE' ? '링크가 새로 바뀌었어요. 매장 관리자에게 새 링크를 받아 주세요.' : '인터넷을 확인하고 다시 해 주세요.'}</p><div class="stack">${r.error === 'NO_INVITE' ? '' : '<button class="big" id="re">다시 하기</button>'}<button class="big soft" id="have">이미 가입했어요</button></div></div>`;
    if ($('#re')) $('#re').onclick = drawJoin; else store.del('join');
    $('#have').onclick = () => drawLogin(); return;
  }
  store.set('shop', r.shop); store.set('shopName', r.store);
  $('#app').innerHTML = `<form class="login join"><h1>${esc(r.store)}<br>재고 앱 가입</h1><p class="sub">신청하면 매장 관리자가 확인한 뒤 쓸 수 있어요.</p>${kakaoTip()}
    <label class="f">이름<input name="who" autocomplete="username" maxlength="20" placeholder="매장에서 쓰는 이름" required></label>
    <p class="gap">어떤 일을 하세요?</p><div class="seg" role="group" aria-label="하는 일">${['디자이너', '파트너'].map(j => `<button type="button" data-job="${j}" aria-pressed="false">${j}</button>`).join('')}</div>
    ${pw('a', '비밀번호 (숫자 6자리)', 'new-password')}${pw('b', '비밀번호 한 번 더', 'new-password')}<p class="err" role="alert"></p>
    <div class="stack"><button class="big">가입 신청하기</button><button type="button" class="big soft" id="have">이미 가입했어요</button></div></form>`;
  bindKakao(); $('#have').onclick = () => drawLogin();
  let job = ''; $$('[data-job]').forEach(b => b.onclick = () => { job = b.dataset.job; $$('[data-job]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $('form').onsubmit = async e => {
    e.preventDefault();
    const f = e.target, name = f.who.value.trim(), a = f.a.value, b = $('form .big:not(.soft):not(.tint)'), bad = m => { $('.err').textContent = m; };
    if (!name) return bad('이름을 넣어 주세요.');
    if (!job) return bad('디자이너인지 파트너인지 골라 주세요.');
    if (!/^\d{6}$/.test(a)) return bad('비밀번호는 숫자 6자리로 넣어 주세요.');
    if (a !== f.b.value) return bad('두 비밀번호가 달라요.');
    b.disabled = true; b.textContent = '신청하는 중';
    let x; try { x = await call({ action: 'joinAsk', invite: store.get('join', ''), name, job, pass: a }); } catch { x = { error: 'NET' }; }
    if (!x.ok) { b.disabled = false; b.textContent = '가입 신청하기'; return bad(x.error === 'NET' ? '연결하지 못했어요. 인터넷을 확인해 주세요.' : MSG[x.error] || MSG.SERVER); }
    store.set('joinKey', { key: x.key, name }); drawWait();
  };
}
let waitT;
function drawWait() {
  const k = store.get('joinKey', null); if (!k) return drawLogin();
  screen = 'wait'; $('#app').className = ''; $('#tabs').hidden = true;
  $('#app').innerHTML = `<div class="login"><h1>${esc(k.name)}님,<br>승인을 기다리고 있어요</h1><p class="sub">${esc(shopName())} 관리자가 승인하면 이 화면이 저절로 바뀌어요. 앱을 닫아도 신청은 남아 있어요.</p>${kakaoTip()}<p class="err" role="alert"></p><div class="stack"><button class="big" id="see">지금 확인하기</button><button class="big soft" id="re">신청 다시 하기</button></div></div>`;
  bindKakao(); $('#see').onclick = e => checkJoin(e.target); $('#re').onclick = () => { store.del('joinKey'); store.get('join', '') ? drawJoin() : drawLogin(); };
  clearInterval(waitT); waitT = setInterval(() => { if (screen !== 'wait') return clearInterval(waitT); if (!document.hidden) checkJoin(); }, 8000);
  checkJoin();
}
let checking = false;
async function checkJoin(btn) {
  const k = store.get('joinKey', null); if (!k || checking) return;
  checking = true;
  let r; try { r = await call({ action: 'joinCheck', key: k.key }); } catch { r = { error: 'NET' }; }
  checking = false;
  if (screen !== 'wait') return;
  if (r.token) { clearInterval(waitT); store.del('joinKey'); store.del('join'); return enter(k.name, r.token); }
  if (r.error === 'NO_JOIN') { clearInterval(waitT); store.del('joinKey'); store.set('name', k.name); return drawLogin('신청할 때 정한 비밀번호로 로그인해 주세요.'); }
  if (r.state === '거절') { clearInterval(waitT); store.del('joinKey'); $('#app h1').textContent = '승인되지 않았어요'; $('#app .sub').textContent = '이름을 잘못 적었을 수 있어요. 매장 관리자에게 물어보고 다시 신청해 주세요.'; $('#see').hidden = true; return; }
  if (btn) toast(r.ok ? '아직 승인 전이에요' : MSG[r.error] || '연결하지 못했어요');
}
/** 로그인하지 않은 폰에서 먼저 보여 줄 화면 */
function startOut() { if (store.get('joinKey', null)) drawWait(); else if (store.get('join', '')) drawJoin(); else drawLogin(); }

/* ---------- 매장 관리자 ---------- */
const joins = () => data.joins || [];
const inviteText = () => `${data.store} 재고 앱 가입 링크예요.\n${joinUrl(data.shop, data.invite)}\n이름과 비밀번호를 정하고 신청하면 관리자가 승인해요.\n아이폰은 사파리, 안드로이드는 크롬으로 열어 주세요.`;
const inviteCard = () => data.invite ? `<div class="card"><b>초대 링크</b><p class="sub">매장 단톡방에 한 번만 보내면 돼요. 쌤이 직접 가입하고, 승인하면 쓸 수 있어요.</p><div class="two"><button class="big soft" id="qr">QR 보기</button><button class="big" id="inv">링크 보내기</button></div></div>` : '';
function bindInvite() {
  if (!data.invite) return;
  $('#inv').onclick = async () => {
    const text = inviteText();
    if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(text); toast('복사했어요. 매장 단톡방에 붙여 넣어 주세요'); } catch { showInvite(); }
  };
  $('#qr').onclick = showInvite;
}
function loadQr() { return window.qrcode ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'qrcode.js?v=' + VERSION; s.onload = ok; s.onerror = no; document.head.append(s); }); }
async function showInvite() {
  openSheet(`<h2>${esc(data.store)} 가입</h2><p class="sub">폰 카메라로 QR을 비추면 가입 화면이 열려요.</p><div class="qr" id="code"></div><p class="fine link-text">${esc(joinUrl(data.shop, data.invite))}</p>
    <div class="stack" style="margin-top:16px"><button class="big soft" id="cp">링크 복사</button><button class="big warn" id="inew">새 링크 만들기</button><button class="big soft" id="x">닫기</button></div>`);
  $('#x').onclick = closeSheet;
  $('#cp').onclick = async () => { try { await navigator.clipboard.writeText(inviteText()); toast('복사했어요'); } catch { toast('복사하지 못했어요. 위 주소를 길게 눌러 주세요'); } };
  $('#inew').onclick = e => sure(e.target, '정말 바꿀까요? 이전 링크와 QR은 못 써요', async () => { const r = await act({ action: 'inviteNew' }, e.target); if (r.ok) { render(); showInvite(); toast('새 링크를 만들었어요'); } });
  try { await loadQr(); const q = window.qrcode(0, 'M'); q.addData(joinUrl(data.shop, data.invite)); q.make(); if ($('#code')) $('#code').innerHTML = q.createSvgTag({ cellSize: 6, margin: 4, scalable: true }); } catch { if ($('#code')) $('#code').outerHTML = '<p class="sub">QR을 만들지 못했어요. 링크를 복사해서 보내 주세요.</p>'; }
}
const joinCards = () => { const l = joins(); return l.length ? `<div class="card"><b>가입 신청 ${l.length}명</b><p class="sub">우리 매장 쌤이 맞는지 이름을 확인해 주세요.</p>${l.map(j => `<div class="row join-row"><span class="l"><b>${esc(j.name)} <i>${esc(j.job)}</i></b><em>${md(j.day)} ${esc(j.at)}${j.known ? ' · 등록된 이름' : ''}</em></span><span class="mini2"><button class="link no" data-jn="${j.id}">거절</button><button class="link" data-jy="${j.id}">승인</button></span></div>`).join('')}${l.length > 1 ? '<button class="big tint" id="joinall">모두 승인</button>' : ''}</div>` : ''; };
function bindJoins() {
  const one = async (id, yes, b) => {
    const r = await act({ action: 'joinAnswer', req: id, yes }, b);
    if (r.error === 'NOT_FOUND') await load().catch(() => {});
    if (r.ok || r.error === 'NOT_FOUND') render();
    if (r.ok) toast(yes ? '승인했어요. 바로 앱을 쓸 수 있어요' : '거절했어요');
  };
  $$('[data-jy]').forEach(b => b.onclick = () => one(b.dataset.jy, true, b));
  $$('[data-jn]').forEach(b => b.onclick = () => sure(b, '정말 거절', () => one(b.dataset.jn, false, b)));
  if ($('#joinall')) $('#joinall').onclick = e => sure(e.target, `${joins().length}명 모두 우리 매장 쌤이 맞아요`, async () => {
    e.target.disabled = true; let n = 0, bad = '';
    for (const j of joins()) { let r; try { r = await call({ action: 'joinAnswer', req: j.id, yes: true, ...(view && { view }) }); } catch { r = {}; } if (r.ok) n++; else bad = `${j.name}: ${MSG[r.error] || MSG.SERVER}`; }
    try { await load(); } catch { offline = true; }
    render(); toast(bad || `${n}명을 승인했어요`);
  });
}
