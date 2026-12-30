'use strict';
/* 직원 아이콘: 그림, 사진, 또는 이름 첫 글자. 사진은 폰에서 작게 줄여 올리고, 받은 사진은 폰에 두고 다시 받지 않는다 */
const ICONS = ['🐰', '🐱', '🐶', '🐻', '🐼', '🦊', '🐯', '🐨', '🐥', '🐧', '🦄', '🐳', '🌷', '🌻', '🍀', '🍑', '🍒', '🍋', '🌙', '🌈'];
let photos = store.get('photos', {});   // 직원 번호 -> { h: 해시, d: 사진 }
const iconOf = id => data.staff.find(s => s.id === id)?.icon || (id === me().id && me().icon) || '';
const picture = d => `<img src="data:image/jpeg;base64,${esc(d)}" alt="">`;
function faceIn(id, name) {
  const i = iconOf(id), p = i[0] === 'p' && photos[id];
  return p && 'p' + p.h === i ? picture(p.d) : esc(i && i[0] !== 'p' ? i : [...name][0] || '');
}
const face = (id, name) => `<i class="face" aria-hidden="true" data-face="${esc(id)}" data-n="${esc(name)}">${faceIn(id, name)}</i>`;
/** 폰에 없는 사진만 받아 화면에 채운다. 화면은 기다리지 않는다 */
async function loadFaces() {
  const own = !view && !peek, now = data, need = [...new Set([...data.staff.map(s => s.id), me().id])].filter(id => { const i = iconOf(id); return i[0] === 'p' && 'p' + photos[id]?.h !== i; });
  if (!need.length) return;
  for (let k = 0; k < need.length; k += 40) {
    let r; try { r = await call({ action: 'photos', ids: need.slice(k, k + 40), ...(peek ? { as: peek } : view && { view }) }); } catch { return; }
    if (!r.ok || data !== now) return;
    Object.assign(photos, r.photos);
  }
  if (own) { const ids = new Set(data.staff.map(s => s.id)); store.set('photos', Object.fromEntries(Object.entries(photos).filter(([id]) => ids.has(id)))); }
  $$('[data-face]').forEach(e => { e.innerHTML = faceIn(e.dataset.face, e.dataset.n); });
}
function forgetFaces() { photos = {}; store.del('photos'); }

/** 가운데를 네모로 잘라 160px로 줄인다. 다시 그리므로 사진에 든 위치 정보도 빠진다 */
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = url; await im.decode();
    const c = document.createElement('canvas'), n = Math.min(im.naturalWidth, im.naturalHeight), x = c.getContext('2d'); c.width = c.height = 160;
    x.fillStyle = '#fff'; x.fillRect(0, 0, 160, 160); x.imageSmoothingQuality = 'high';
    x.drawImage(im, (im.naturalWidth - n) / 2, (im.naturalHeight - n) / 2, n, n, 0, 0, 160, 160);
    for (const q of [.8, .6, .4]) { const d = c.toDataURL('image/jpeg', q).split(',')[1]; if (d.length <= 24000) return d; }
  } finally { URL.revokeObjectURL(url); }
  throw new Error('BIG');
}
function askIcon() {
  if (peek) return toast(MSG.PEEK);
  const was = iconOf(me().id); let pick = null;   // 아직 고르지 않았으면 null
  openSheet(`<h2>내 아이콘</h2><p class="sub">같은 매장 사람에게 이름과 함께 보여요.</p><p class="facebig">${face(me().id, me().name)}</p>
    <div class="icons">${ICONS.map(i => `<button data-i="${i}" aria-pressed="${i === was}">${i}</button>`).join('')}</div>
    <p class="err" role="alert"></p><input type="file" id="file" accept="image/*" hidden>
    <div class="stack"><button class="big" id="ok" disabled>이걸로 하기</button><button class="big soft" id="photo">사진 올리기</button>${was ? '<button class="big soft" id="none">이름 첫 글자로 되돌리기</button>' : ''}<button class="big soft" id="x">닫기</button></div>`);
  const show = (v, html) => { pick = v; $('#sheet .face').innerHTML = html; $('#ok').disabled = false; $('#sheet .err').textContent = ''; $$('#sheet [data-i]').forEach(b => b.setAttribute('aria-pressed', b.dataset.i === v.icon)); };
  const save = async (v, b) => { const r = await act({ action: 'iconSet', view: '', ...v }, b); if (r.ok) { closeSheet(); render(); toast('아이콘을 바꿨어요'); } };
  $$('#sheet [data-i]').forEach(b => b.onclick = () => show({ icon: b.dataset.i }, b.dataset.i));
  $('#photo').onclick = () => $('#file').click();
  $('#file').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const d = await shrink(f); if ($('#ok')) show({ photo: d }, picture(d)); } catch { if ($('#sheet .err')) $('#sheet .err').textContent = '이 사진은 열지 못했어요. 다른 사진을 골라 주세요.'; }
  };
  $('#ok').onclick = e => save(pick, e.target);
  if ($('#none')) $('#none').onclick = e => save({ icon: '' }, e.target);
  $('#x').onclick = closeSheet;
}
