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
  $('#app').innerHTML = `<form class="login join"><h1>${BRAND}<br>앱 가입</h1><p class="sub">매장: ${esc(r.store)}<br>신청하면 매장 관리자가 확인한 뒤 쓸 수 있어요.</p>${kakaoTip()}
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
/* ---------- 첫 화면 ---------- */
/** 앱 아이콘 그림. 배경은 그림 한 장이고, 움직이는 부분만 위에 그린다 */
const APP = 'HAPPYNIAN 재고 시스템';   // 첫 화면 글자. 홈 화면 앱 이름(해피 재고관리)은 index.html과 manifest.webmanifest에 있다
const SCENE = 'icons/scene.webp?v=art1';   // 앱 버전이 바뀌어도 다시 받지 않는다. 그림을 바꾸면 이 값도 바꾼다
const scene = () => {
  const line = (d, c, i) => `<path class="${c}" style="--i:${i}" pathLength="1" d="${d}"/>`;
  return `<svg class="scene" viewBox="0 -200 1024 1224" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs><radialGradient id="lamp" gradientUnits="userSpaceOnUse" cx="425" cy="128" r="330"><stop stop-color="#ffcf33" stop-opacity=".9"/><stop offset="1" stop-color="#ffcf33" stop-opacity="0"/></radialGradient><clipPath id="body"><path d="M440 560H620L604 620L562 780H440Z"/></clipPath></defs>
    <image href="${SCENE}" y="-200" width="1024" height="1224"/>
    <path class="glow" fill="url(#lamp)" d="M292 132Q425 168 558 132L760 200V460H90V200Z"/>
    <g class="eyes"><ellipse cx="480" cy="381" rx="16.5" ry="20"/><ellipse cx="674" cy="397" rx="16.5" ry="20"/></g>
    ${['M172 428L188 465', 'M116 450L164 483', 'M109 515L158 511'].map((d, i) => `<g class="spark" style="--i:${i}"><path d="${d}" stroke="#fff" stroke-width="25"/><path d="${d}" stroke="#f0a400" stroke-width="18"/><path d="${d}" stroke="#ffd60a" stroke-width="13" transform="translate(0 -2)"/></g>`).join('')}
    <g clip-path="url(#body)"><path class="heart" fill="#fe0000" d="M545 744C520 722 501 706 501 686C501 668 513 661 524 661C536 661 546 669 550 680C556 669 567 661 578 661C592 661 600 672 598 687C595 706 570 722 545 744Z"/></g>
    ${['M639 655L651 671L680 647', 'M627 702L638 721L666 695', 'M613 751L624 769L654 744'].map((d, i) => line(d, 'tick', i)).join('')}
    <path class="beam" d="M208 663L291 666L225 734L134 732Z"/><ellipse class="lens" cx="250" cy="651" rx="40" ry="11"/>
    <path class="laser" d="M104 744L241 749"/></svg>`;
};
function drawLanding() {
  const join = store.get('join', '');
  screen = 'landing'; $('#app').className = 'landing'; $('#tabs').hidden = true;
  $('#app').innerHTML = `${scene()}<div class="hello"><h1>${APP}</h1><p class="sub">찍으면 끝나는 재고 관리</p>
    <div class="stack"><button class="big" id="go">${join ? '가입 신청하기' : '로그인'}</button>${join ? '<button class="big soft" id="have">이미 가입했어요</button>' : ''}</div></div>`;
  $('#go').onclick = () => { if (join) drawJoin(); else drawLogin(); arrive(); };
  if (join) $('#have').onclick = () => { drawLogin(); arrive(); };
}
/** 첫 화면이나 로그인에서 넘어온 화면이 아래에서 부드럽게 올라온다 */
function arrive() { const a = $('#app'); a.classList.remove('arrive'); void a.offsetWidth; a.classList.add('arrive'); setTimeout(() => a.classList.remove('arrive'), 950); }
/** 로그인된 폰에서 앱을 켤 때 2.5초쯤 덮어 보여 준다. 홈은 그 뒤에서 그대로 열리고, 누르면 바로 넘어간다 */
const SPLASH = 2000;   // 그림이 다 보이고 나서 넘어가기 시작할 때까지 (ms). 그림이 먼저 사라지고 홈이 올라오는 데 0.6초가 더 걸린다
function splash() {
  const skip = sessionStorage.getItem('bc.updated'); sessionStorage.removeItem('bc.updated');   // 새 버전으로 스스로 바뀐 때는 건너뛴다
  if (skip || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const el = document.createElement('div'), end = () => { if (el.classList.contains('bye')) return; el.classList.add('bye'); arrive(); setTimeout(() => el.remove(), 620); };
  el.id = 'splash'; el.innerHTML = `${scene()}<b>${APP}</b>`; el.onclick = end;
  document.body.append(el);
  // 그림이 늦게 오면 기다리지 않는다
  const im = new Image(), late = setTimeout(end, 900); im.onerror = () => { clearTimeout(late); el.remove(); };
  im.onload = () => { if (!el.isConnected || el.classList.contains('bye')) return; clearTimeout(late); void el.offsetWidth; el.classList.add('on'); setTimeout(end, SPLASH); };
  im.src = SCENE;
}
/** 로그인하지 않은 폰에서 먼저 보여 줄 화면 */
function startOut() { if (store.get('joinKey', null)) drawWait(); else drawLanding(); }

/* ---------- 매장 관리자 ---------- */
const joins = () => data.joins || [];
const inviteText = () => `${BRAND} 앱 가입 링크예요.\n매장: ${data.store}\n${joinUrl(data.shop, data.invite)}\n이름과 비밀번호를 정하고 신청하면 관리자가 승인해요.\n아이폰은 사파리, 안드로이드는 크롬으로 열어 주세요.`;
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
