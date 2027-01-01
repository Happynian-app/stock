'use strict';
/* 재고: 색으로 나눈 분류, 부족한 약 먼저, 자주 쓰는 약 */
let stockQ = '', stockCat = '', often = null;   // often: 서버가 준 자주 쓰는 약. 사람이 바뀌면 다시 받는다
const CATS = [['often', '자주사용'], ['dye', '염모제'], ['mix', '조정색'], ['bleach', '탈색제'], ['perm', '펌제'], ['oxi', '산화제'], ['care', '케어·기타'], ['style', '스타일링'], ['shop', '판매품'], ['use', '공용품']];
const catOf = p => (CATS.find(c => c[1] === p.kind) || CATS[6])[0];
const low = p => p.count > 0 && p.base > 0 && p.count < p.base;
const isLack = p => p.count !== null && (p.count <= 0 || low(p));
const byLack = (a, b) => (a.count > 0) - (b.count > 0) || (b.base - b.count) - (a.base - a.count);
const oftenKey = () => `${data.shop}|${me().id}`;
async function loadOften() {
  const k = oftenKey(), r = await call({ action: 'often', ...(peek && { as: peek }) });
  if (!data || k !== oftenKey()) return;
  often = { ...r, key: k, at: Date.now() };
}
/** 여러 분류가 섞인 목록에서는 산화제라고 밝힌다 */
const mixName = p => { const n = longName(p); return p.kind === '산화제' && p.brand && !n.includes('산화제') ? n.replace(p.brand, p.brand + ' 산화제') : n; };
function stockRow(p, more = '', mix = !stockCat) {
  const tap = me().admin && !me().readonly, tag = tap ? 'button' : 'div';
  const have = p.count === null ? '<em>아직 안 셌어요</em>' : `${p.count <= 0 ? '<i class="tag red">품절</i>' : `${low(p) ? '<i class="tag amber">부족</i>' : ''}<strong>${p.count}개</strong>`}${p.base > 0 && p.count < p.base ? `<em>기준 ${p.base}개</em>` : ''}`;
  return `<${tag} class="row"${tap ? ` data-e="${esc(p.code)}"` : ''}><i class="dot c-${catOf(p)}"></i><span class="l"><b>${esc(more || mix ? mixName(p) : full(p))}</b><em>${more || (p.price === null ? '가격 확인 중' : won(p.price))}</em></span><span class="have">${have}</span></${tag}>`;
}
function stockGroups(l) {
  const m = new Map(); l.forEach(p => { const k = lineKey(p); if (!m.has(k)) m.set(k, []); m.get(k).push(p); });
  return [...m].map(([k, x]) => `<p class="sec">${esc(k)}</p><div class="list">${x.map(p => stockRow(p)).join('')}</div>`).join('');
}
/** 분류 안에서는 브랜드 라인마다 접어 두고, 누르면 펼친다. 라인이 하나뿐이면 바로 보여 준다 */
const openLines = new Set();
function stockLines(l) {
  const m = new Map(); l.forEach(p => { const k = lineKey(p); if (!m.has(k)) m.set(k, []); m.get(k).push(p); });
  const lacks = l.filter(isLack).sort(byLack), first = x => [...x.filter(isLack).sort(byLack), ...x.filter(p => !isLack(p))];
  if (m.size < 2) return stockGroups(first(l));
  const fold = (k, x, red) => {
    const id = `${stockCat}|${k}`, on = openLines.has(id), n = red ? 0 : x.filter(isLack).length;
    return `<div class="list fold"><button class="row" data-l="${esc(id)}" aria-expanded="${on}"><span class="l"><b${red ? ' class="red"' : ''}>${esc(k)}</b><em>${x.length}종${n ? ` · <u class="red">부족 ${n}</u>` : ''}</em></span></button>${on ? x.map(p => stockRow(p, '', red)).join('') : ''}</div>`;
  };
  return (lacks.length ? fold('부족한 약', lacks, true) : '') + [...m].map(([k, x]) => fold(k, first(x), false)).join('');
}
const lackBox = (l, all) => { const s = all ? l : l.slice(0, 8); return `<p class="sec red">부족한 약 ${l.length}</p><div class="list">${s.map(p => stockRow(p)).join('')}</div>${l.length > s.length ? `<button class="big soft" id="more" style="margin-top:10px">${l.length}개 모두 보기</button>` : ''}`; };
let lackAll = false;
function drawStock() {
  const seen = products.filter(p => p.count !== null), cats = view ? CATS.slice(1) : CATS;   // 자주사용은 본인 매장에서만
  if (view && stockCat === 'often') stockCat = '';
  $('#app').innerHTML = top_('매장재고') + (seen.length ? `<div class="find"><label class="f"><input id="q" type="search" autocomplete="off" placeholder="제품 이름이나 호수" aria-label="매장재고 찾기" value="${esc(stockQ)}"></label></div>
    <div class="cats">${cats.map(([k, t]) => { const l = k === 'often' ? [] : seen.filter(p => catOf(p) === k), n = l.filter(isLack).length; return `<button class="cat c-${k}" data-c="${k}"><b>${t}</b><em>${k === 'often' ? '내 10위' : l.length + '종'}</em>${n ? `<i>부족 ${n}</i>` : ''}</button>`; }).join('')}</div><div id="list"></div>`
    : `<div class="empty"><h2>아직 센 재고가 없어요</h2><p class="sub">${me().admin ? '관리에서 재고 체크를 시작해 주세요.' : '관리자가 재고를 세면 여기에 보여요.'}</p></div>`);
  bindTop();
  if (!seen.length) return;
  const show = () => {
    const q = stockQ.trim(), none = t => `<p class="sub empty">${t}</p>`;
    $$('[data-c]').forEach(b => b.setAttribute('aria-expanded', !q && b.dataset.c === stockCat));
    let h;
    if (q) h = stockGroups(search(q, seen)) || none('해당하는 제품이 없어요.');
    else if (stockCat === 'often') h = oftenList(none);
    else if (stockCat) {
      const l = seen.filter(p => catOf(p) === stockCat);
      h = l.length ? stockLines(l) : none('아직 센 제품이 없어요.');
    } else { const s = seen.filter(isLack).sort(byLack); h = s.length ? lackBox(s, lackAll) : none('부족한 약이 없어요.<br>위에서 분류를 누르면 재고가 보여요.'); }
    $('#list').innerHTML = h;
    $$('#list [data-e]').forEach(b => b.onclick = () => editProduct(products.find(p => p.code === b.dataset.e)));
    $$('#list [data-l]').forEach(b => b.onclick = () => { const k = b.dataset.l; if (openLines.has(k)) openLines.delete(k); else openLines.add(k); show(); });
    if ($('#more')) $('#more').onclick = () => { lackAll = true; show(); };
  };
  $('#q').oninput = e => { stockQ = e.target.value; show(); };
  $$('[data-c]').forEach(b => b.onclick = () => { const k = b.dataset.c; stockCat = !stockQ.trim() && stockCat === k ? '' : k; stockQ = $('#q').value = ''; show(); });
  show();
  if (!view && (often?.key !== oftenKey() || !often.ok || Date.now() - often.at > 60000)) {
    loadOften().catch(() => { if (often?.key !== oftenKey()) often = { ok: false, key: oftenKey(), at: 0 }; }).then(() => { if (screen === 'stock' && stockCat === 'often' && !stockQ.trim() && $('#list')) show(); });
  }
}
function oftenList(none) {
  if (often?.key !== oftenKey()) return none('불러오는 중이에요.');
  if (!often.ok) return none('불러오지 못했어요. 매장재고 탭을 다시 눌러 주세요.');
  const l = often.list.map(o => [products.find(p => p.code === o.code), o.n]).filter(x => x[0]);
  if (!l.length) return none('아직 꺼낸 기록이 없어요.<br>약을 꺼내면 많이 쓴 순서로 여기에 보여요.');
  return `<p class="sec">${esc(me().name)}님이 자주 쓰는 약</p><div class="list">${l.map(([p, n], i) => stockRow(p, `${i + 1}위 · 최근 7개월 ${n}개`)).join('')}</div><p class="fine">${often.past ? '앱에서 꺼낸 개수에 앱을 쓰기 전 6월부터 11월까지 주문한 개수를 더했어요.' : '앱에서 꺼낸 개수로 정했어요.'} 판매품, 스타일링, 공용품은 빠져요.</p>`;
}
