'use strict';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEEP = window.KEEP || 'bc.', HOME = window.DEFAULT_SHOP || 'flagship';
const store = {
  get(k, d) { try { const v = localStorage.getItem(KEEP + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(KEEP + k, JSON.stringify(v)); } catch { /* 저장 공간이 막힌 브라우저 */ } },
  del(k) { try { localStorage.removeItem(KEEP + k); } catch { /* 위와 같음 */ } }
};
const newId = () => Date.now().toString(36) + Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(16).padStart(2, '0')).join('');
const won = n => `${Math.round(n).toLocaleString('ko-KR')}원`;
const md = d => { const [, m, x] = d.split('-').map(Number); return `${m}월 ${x}일`; };
const addDays = (d, n) => { const [y, m, x] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, x + n)).toISOString().slice(0, 10); };
const weekName = w => w === data.week ? '이번 주' : w === addDays(data.week, -7) ? '지난주' : `${md(w)} 주`;
const weekSpan = w => `${md(w)} ~ ${md(addDays(w, 6))}`;

/* 어느 매장 앱인지. 링크의 ?shop= 으로 정하고 폰에 기억한다 */
const urlShop = new URLSearchParams(location.search).get('shop');
if (/^[a-z0-9-]{2,30}$/.test(urlShop || '')) store.set('shop', urlShop);
const urlJoin = new URLSearchParams(location.search).get('join');
if (/^[0-9a-f]{16}$/.test(urlJoin || '')) store.set('join', urlJoin);   // 초대 링크. 가입을 마치면 지운다
const BRAND = '해피니언 재고';   // 화면과 안내 문구에 쓰는 앱 이름. 매장 이름은 따로 적는다
const shop = () => store.get('shop', HOME);
const shopName = () => data?.store || store.get('shopName', shop() === 'flagship' ? '플래그십' : '매장');
let token = store.get('token', '');
let data = null, products = [];
let queue = store.get('queue', []);     // 아직 서버에 저장되지 않은 것
let issues = store.get('issues', []);   // 저장이 거절돼 사람이 봐야 하는 것
let screen = 'login', line = null, offline = false, seq = 0;
let view = '';                          // 다른 매장을 보는 중이면 그 매장의 주소 이름. 앱을 다시 열면 우리 매장으로 돌아온다
let peek = '';                          // 최고 관리자가 쌤 화면을 그대로 보는 중이면 그 쌤의 번호. 저장은 안 된다
const slot = k => view ? `${k}:${view}` : k;   // 폰에 남기는 하던 일은 매장마다 따로
const me = () => data.me;

/* ---------- 서버 ---------- */
const MSG = {
  WRONG: '이름이나 비밀번호가 맞지 않아요.', LOCKED: '여러 번 틀려서 잠겼어요. 1시간 뒤에 다시 하거나 관리자에게 초기화를 부탁해 주세요.',
  WEAK: '더 어려운 숫자로 정해 주세요. 같은 숫자나 이어지는 숫자는 쓸 수 없어요.',
  LOGIN: '다시 로그인해 주세요.', ADMIN: '관리자만 할 수 있어요.', BUSY: '잠시 후 다시 해 주세요.', SERVER: '저장하지 못했어요. 잠시 후 다시 해 주세요.',
  HAS_PACK: '이 제품에는 상자 바코드가 이미 있어요.', NO_PRODUCT: '제품을 찾을 수 없어요.', NOT_FOUND: '기록을 찾을 수 없어요.',
  BAD_PHOTO: '이 사진은 쓸 수 없어요. 다른 사진을 골라 주세요.', BAD_INPUT: '입력한 내용이 올바르지 않아요.', TOO_LATE: '이미 확정됐어요. 고치려면 관리자에게 말해 주세요.', PAID: '입금 확인이 끝난 주예요. 고치려면 관리자가 입금 확인을 먼저 풀어야 해요.',
  OWN_SHORT: 'MY약장에 남은 개수보다 많아요. MY약장에서 개수를 확인해 주세요.',
  WEEK_OPEN: '이번 주는 일요일이 지나야 확인할 수 있어요.', CHANGED: '그 사이 내용이 바뀌었어요. 다시 확인해 주세요.', PICK_FIRST: '목록에 없는 이름으로 신청한 개인 주문이 있어요. 어떤 제품인지 먼저 골라 주세요.', WISH_FULL: '확인을 기다리는 신청이 너무 많아요. 관리자에게 알려 주세요.', NO_PRICE: '가격이 없는 제품이 있어요. 가격을 먼저 넣어 주세요.',
  SAME_NAME: '같은 이름이 이미 있어요. 구분되게 적어 주세요.', LAST_ADMIN: '관리자가 한 명은 있어야 해요.', SELF: '본인은 뺄 수 없어요.',
  TOP_ONLY: '최고 관리자만 할 수 있어요.', LAST_TOP: '최고 관리자가 한 명은 있어야 해요.', NOT_JOINED: '첫 로그인을 마친 분만 정할 수 있어요.', SAME_SLUG: '이미 쓰는 영문 이름이에요. 다르게 적어 주세요.',
  NO_INVITE: '초대 링크가 바뀌었어요. 매장 관리자에게 새 링크를 받아 주세요.', HAS_NAME: '이미 가입한 이름이에요. 같은 이름이 있으면 구분되게 적어 주세요.', WAIT_NAME: '같은 이름으로 먼저 신청한 분이 있어요. 본인이면 그때 정한 비밀번호를 넣고, 아니면 이름을 구분되게 적어 주세요.',
  WAIT: '아직 관리자가 승인하지 않았어요. 관리자에게 알려 주세요.', JOIN_FULL: '신청이 너무 많이 쌓였어요. 관리자에게 알려 주세요.', NO_JOIN: '신청을 찾을 수 없어요.', ADMIN_NAME: '관리자로 정해 둔 이름이에요. 직원 화면의 첫 로그인 코드로 로그인하게 해 주세요.',
  IN_GROUP: '이미 다른 묶음에 들어 있는 매장이에요.', NO_VIEW: '이 매장을 볼 권한이 없어요.', PEEK: '미리보기라서 저장하지 않았어요.', PEEK_OWN: '미리보기에서는 볼 수만 있어요. 본인 폰에서 눌러 주세요.', VIEW_ONLY: '다른 매장에서는 할 수 없는 일이에요.',
  NO_STORE: '매장 코드가 맞지 않아요. 관리자에게 받은 링크로 다시 열어 주세요.', NO_ORDER_SHEET: '이 매장은 주문표가 연결돼 있지 않아요. 직접 넣기를 써 주세요.',
  NO_SHEET: '주문표 시트를 열지 못했어요. 시트가 지워졌거나 권한이 바뀌었는지 확인해 주세요.'
};
async function call(body) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 40000);
  try {
    if (body.action !== 'orderSheet') {
      const r = await fetch(window.API_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: window.API_KEY }, body: JSON.stringify({ q: { token, shop: shop(), ...body } }), signal: c.signal });
      return r.ok ? await r.json() : { ok: false, error: 'SERVER' };
    }
    if (!window.SHEET_URL) return { ok: false, error: 'NO_ORDER_SHEET' };
    // 주문표는 구글 시트에 있어 Apps Script가 읽는다. text/plain 이라야 사전 요청 없이 받는다
    const r = await fetch(window.SHEET_URL, { method: 'POST', body: JSON.stringify({ token, ...body }), signal: c.signal });
    return await r.json();
  } finally { clearTimeout(t); }
}
function setData(r) { data = r; products = r.products; }
async function load() {
  const at = seq, v = view, w = peek, r = await call({ action: 'boot', ...(w ? { as: w } : v && { view: v }), ...(data?.tag && { have: data.tag }) });
  if (v !== view || w !== peek) return r;   // 받는 사이에 다른 매장으로 옮겼다
  if (!r.ok) {
    if (r.error === 'LOGIN') signOut(MSG.LOGIN);
    if (r.error === 'NOT_FOUND' && w && data?.me.id === w) leavePeek();   // 보는 중에 그만둔 직원이 됐다
    if (r.error === 'NO_VIEW' && v && data?.shop === v) { toast(MSG.NO_VIEW); hq = null; leaveStore(); }   // 보는 중에 권한이 빠졌다
    return r;
  }
  offline = false;
  if (r.same) { loadFaces(); return r; }   // 바뀐 것이 없다
  // 받는 사이에 새로 찍은 것이 있거나 보내는 중이면 화면 쪽이 더 최신이다
  if (!data || (at === seq && !queue.length)) {
    const fresh = !data;
    setData(r); if (!v && !w) { store.set('data', r); store.set('shopName', r.store); }
    if (fresh) queue.forEach(applyLocal);
    loadFaces();
  }
  return r;
}
/** 결과를 바로 알아야 하는 관리 작업. 성공하면 새로 불러온다 */
async function act(job, btn) {
  if (peek) { toast(MSG.PEEK); return { ok: false, error: 'PEEK' }; }
  const t = btn && btn.textContent;
  if (btn) { btn.disabled = true; btn.textContent = '저장하는 중'; }
  let r;
  try { r = await call({ id: newId(), ...(view && { view }), ...job }); } catch { r = { ok: false, error: 'SERVER' }; }
  if (r.ok || r.error === 'CHANGED') { try { await load(); } catch { offline = true; } }
  if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = t; }
  if (!r.ok) toast(MSG[r.error] || MSG.SERVER);
  return r;
}

/* ---------- 보내기 대기줄 ---------- */
function push(job) {
  if (peek) return void setTimeout(() => toast(MSG.PEEK));
  if (view) job.view = view;
  seq++; queue.push(job); store.set('queue', queue); applyLocal(job); pump();
}
let pumping = false;
async function pump() {
  if (pumping || !token) return;
  pumping = true;
  let rejected = false, sent = false;
  while (queue.length) {
    paintSync();
    let r;
    try { r = await call(queue[0]); } catch { r = null; }
    if (!r || r.error === 'BUSY' || r.error === 'SERVER') {
      offline = true; paintSync();
      await new Promise(f => setTimeout(f, 5000));
      continue;
    }
    if (r.error === 'LOGIN') { pumping = false; return signOut(MSG.LOGIN); }
    offline = false; sent = true;
    const job = queue.shift(); store.set('queue', queue);
    if (!r.ok) { rejected = true; issues.push({ ...job, error: r.error, by: r.by || '' }); store.set('issues', issues); }
  }
  pumping = false;
  if (sent) { try { await load(); } catch { offline = true; } redraw(); }
  if (rejected) toast('저장하지 못한 것이 있어요. 홈에서 확인해 주세요');
  paintSync();
}
function bill(week, staff, name, sum) {
  let b = data.bills.find(x => x.week === week && x.staff === staff);
  if (!b) data.bills.push(b = { week, staff, name, sum: 0, noPrice: 0, paid: 0 });
  b.sum += sum;
}
const charged = o => o.kind === '구매' || o.kind === '내수';   // 쌤이 매장에 내는 것
const GOODS = ['판매품', '스타일링'];   // 고객에게 팔거나 쌤이 직접 쓰려고 사는 제품
const billed = o => charged(o) && !['취소', '아니에요'].includes(o.state);
function setState(o, state) {
  const p = products.find(x => x.code === o.code), was = billed(o), mine = ownOut(o);
  if (state === '취소' && o.state !== '취소' && p && p.count !== null) p.count += o.n;
  o.state = state;
  if (mine && !ownOut(o)) ownMove(o.code, -o.n);
  if (was && !billed(o) && data.bills.some(b => b.week === o.week && b.staff === o.user)) bill(o.week, o.user, o.userName, -(o.price ?? p?.price ?? 0) * o.n);
}
function applyLocal(j) {
  if ((j.view || '') !== view) return;   // 다른 매장에서 저장한 것
  data.tag = '';   // 화면에서 먼저 바꿨으니 다음에는 전체를 다시 받는다
  const p = products.find(x => x.code === j.code);
  if (j.action === 'take') {
    const shop = j.user === 'STORE', u = shop ? { name: '매장' } : data.staff.find(s => s.id === j.user) || { name: '' };
    j.items.forEach((x, i) => {
      const q = products.find(y => y.code === x.code); if (!q) return;
      const o = { at: '방금', day: data.today, week: data.week, code: x.code, n: x.n, price: q.price, kind: shop ? '매장' : j.use ? j.use : j.order ? '주문분' : '구매', taker: me().id, takerName: me().name, user: j.user, userName: u.name, id: j.id, line: i + 1, state: shop || j.use === '판매' || j.user === me().id ? '확정' : '확인중' };
      data.outs.push(o);
      if (ownOut(o)) ownMove(o.code, o.n);
      if (q.count !== null) q.count -= x.n;
      if (charged(o) && (me().admin || o.user === me().id)) bill(o.week, o.user, o.userName, (q.price ?? 0) * x.n);
    });
  }
  if (j.action.startsWith('own')) applyOwn(j);
  if (j.action === 'receive') applyReceive(j);
  if (j.action === 'cancel') data.outs.filter(o => o.id === j.target && (!j.line || o.line === j.line)).forEach(o => setState(o, '취소'));
  if (j.action === 'answer') data.outs.filter(o => o.id === j.target && o.state === '확인중').forEach(o => setState(o, j.yes ? '확정' : '아니에요'));
  if (j.action === 'save' && p) {
    j.prev ??= { units: [...p.units], pack: p.pack, packQty: p.packQty, count: p.count };
    if (!p.units.includes(j.barcode) && p.pack !== j.barcode) {
      if (j.packQty) { p.pack = j.barcode; p.packQty = j.packQty; } else p.units.push(j.barcode);
    }
    p.absent = false;
    p.count = j.mode === 'set' ? j.count : (p.count || 0) + j.count;
  }
  if (j.action === 'absent') products.forEach(x => { if (j.codes.includes(x.code) && !(j.on && x.count !== null)) x.absent = j.on; });
  if (j.action === 'link' && p && !findBarcode(j.barcode)) { p.units.push(j.barcode); p.absent = false; }
  if (j.action === 'unlink' && p) Object.assign(p, { units: [], pack: '', packQty: 0, count: null });
  if (j.action === 'add' && !p) products.push({ code: j.code, kind: j.kind, brand: j.brand, line: j.line, name: j.name, vol: '', price: null, base: 0, first: true, absent: false, units: [], pack: '', packQty: 0, count: null });
}

/* ---------- 라인 묶기 ---------- */
const lineKey = p => p.kind === '염모제' ? `${p.brand} ${p.line}`.trim() : p.kind === '산화제' ? '산화제' : GOODS.includes(p.kind) ? `${p.line}` : p.kind;
const label = p => (['산화제', '공용품', ...GOODS].includes(p.kind) && p.brand && !p.name.startsWith(p.brand) ? p.brand + ' ' : '') + p.name;
const dup = p => products.some(q => q !== p && lineKey(q) === lineKey(p) && label(q) === label(p));
const full = p => label(p) + (p.vol && dup(p) ? ` (${p.vol})` : '');
const isDone = p => p.units.length > 0 && p.count !== null;   // 바코드만 모인 제품은 아직 세야 한다
const want = p => p.first && (!p.absent || p.count !== null);   // 지금 등록할 제품
function lines() {
  const m = new Map();
  products.forEach(p => {
    const sec = p.kind === '염모제' ? '염모제' : [...GOODS, '공용품'].includes(p.kind) ? p.kind : '펌제·산화제·기타', k = sec + '|' + lineKey(p);
    if (!m.has(k)) m.set(k, { key: k, sec, name: lineKey(p), items: [] });
    m.get(k).items.push(p);
  });
  const order = ['염모제', '펌제·산화제·기타', '스타일링', '판매품', '공용품'], none = l => l.items.some(p => p.first) ? 0 : 1;
  return [...m.values()].sort((a, b) => order.indexOf(a.sec) - order.indexOf(b.sec) || none(a) - none(b));
}
const inLine = () => (lines().find(l => l.key === line) || { items: [], name: '' });
const findBarcode = bc => products.find(p => p.units.includes(bc) || p.pack === bc);
/** 색이 달라도 바코드가 같은 제품들 (미엘 조정색 등). 하나뿐이면 빈 목록 */
const sharing = bc => { const l = products.filter(p => p.units.includes(bc) || p.pack === bc); return l.length > 1 ? l : []; };
const siblings = p => products.filter(q => q !== p && q.brand === p.brand && lineKey(q) === lineKey(p));
const norm = s => { s = String(s).trim(); return /^\d{12}$/.test(s) ? '0' + s : s; };

const longName = p => { const l = lineKey(p), f = full(p); return ['펌제', '산화제', '탈색제', '케어·기타', '공용품', ...GOODS].includes(p.kind) ? f : `${l} ${f}`; };
const nameOf = code => { const p = products.find(x => x.code === code); return p ? longName(p) : code; };

/* ---------- 아래에서 올라오는 창 ---------- */
let paused = false, focusBack = null;
function openSheet(html) {
  paused = true; focusBack ??= document.activeElement;
  const s = $('#sheet'); s.innerHTML = html; s.hidden = false; $('#dim').hidden = false; s.scrollTop = 0;
  $('#app').inert = true; $('#tabs').inert = true;
  s.tabIndex = -1; s.focus({ preventScroll: true });
}
/** keep: 방금 저장한 박스가 아직 화면에 있어도 다시 읽지 않는다 */
function closeSheet(keep) {
  $('#sheet').hidden = true; $('#dim').hidden = true; $('#app').inert = false; $('#tabs').inert = false;
  if (focusBack && focusBack.isConnected) focusBack.focus({ preventScroll: true });
  focusBack = null; last = ''; hits = 0; if (keep !== true) held = '';
  setTimeout(() => { paused = !$('#sheet').hidden; }, 500);
}
$('#dim').onclick = closeSheet;
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });

let toastT;
function toast(msg, undo) {
  const t = $('#toast'); clearTimeout(toastT);
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button>되돌리기</button>' : ''}`;
  if (undo) $('button', t).onclick = () => { t.classList.remove('on'); undo(); };
  t.classList.add('on');
  toastT = setTimeout(() => t.classList.remove('on'), undo ? 6000 : 3500);
}
function paintSync() {
  const el = $('#sync'); if (!el) return;
  el.className = 'sync' + (offline ? ' bad' : '');
  el.textContent = offline ? (queue.length ? `저장 대기 ${queue.length}개` : '연결 안 됨') : queue.length ? `저장 중 ${queue.length}` : '저장됨';
}

/** 바코드만으로 구분할 수 없는 제품: 박스를 보고 사람이 고른다. first: 먼저 보여 줄 제품인지, more: 여기에 없을 때 */
function choose(bc, first, fn, more) {
  const own = sharing(bc), all = [...new Set([...own, ...own.flatMap(siblings)])], a = all.filter(first), b = all.filter(p => !first(p));
  const chips = l => `<div class="chips">${l.map(p => `<button class="chip" data-code="${esc(p.code)}">${esc(full(p))}</button>`).join('')}</div>`;
  openSheet(`<h2>어떤 색이에요?</h2><p class="sub">${esc(own[0].brand)} 제품은 색이 달라도 바코드가 같아요. 박스에 적힌 색을 골라 주세요.</p>
    ${a.length ? chips(a) : ''}${b.length ? (a.length ? '<p class="gap">다른 색</p>' : '') + chips(b) : ''}
    <div class="stack" style="margin-top:20px">${more ? '<button class="big soft" id="more">여기에 없어요</button>' : ''}<button class="big soft" id="x">다시 찍기</button></div>`);
  $$('#sheet [data-code]').forEach(b => b.onclick = () => fn(products.find(p => p.code === b.dataset.code)));
  if (more) $('#more').onclick = more;
  $('#x').onclick = closeSheet;
}

/* 아이폰 사파리는 화면 설정만으로는 확대가 안 막힌다 */
['gesturestart', 'gesturechange'].forEach(t => document.addEventListener(t, e => e.preventDefault(), { passive: false }));

/* ---------- 새 버전으로 바꾸기 ---------- */
const VERSION = new URL(document.querySelector('script[src^="core.js"]').src).searchParams.get('v') || '';
let newer = '';   // 올라와 있는 더 새로운 버전
/** 앱을 켜 둔 채 쓰면 예전 화면이 계속 남는다. 올라온 버전을 보고 다르면 바꾼다 */
async function checkVersion() {
  try {
    const t = await (await fetch('index.html?t=' + Date.now(), { cache: 'no-store' })).text(), v = t.match(/core\.js\?v=([\w.-]+)/)?.[1];
    if (!v || v === VERSION || v === newer) return;
    newer = v;
    if (!swapVersion()) toast('앱이 새로 바뀌었어요. 이 화면을 나가면 적용돼요');
  } catch { /* 연결이 안 되면 다음에 다시 본다 */ }
}
/** 하던 일이 없을 때만 바꾼다. 바꿨으면 true */
function swapVersion() {
  if (!newer || queue.length || basket.length || ownBasket.length || priceEdit.size || baseEdit.size || ['scan', 'take', 'recv', 'ownscan'].includes(screen) || !$('#sheet').hidden || document.activeElement?.tagName === 'INPUT') return false;
  try { if (sessionStorage.getItem(KEEP + 'swap') === newer) return false; sessionStorage.setItem(KEEP + 'swap', newer); } catch { return false; }   // 같은 버전으로 두 번 바꾸지 않는다
  try { sessionStorage.setItem('bc.updated', '1'); } catch { /* 없어도 된다 */ }
  location.replace(location.pathname + '?v=' + newer);
  return true;
}
