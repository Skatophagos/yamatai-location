/* 邪馬臺國道里推演 — interface: language, controls, map drawing, tables. */
{
const D = window.WaData, TEXT = window.WaText, I = window.WaI18n, U = window.WaEngine.util, R = Math.PI / 180;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
new MutationObserver(() => { for (const c of document.querySelectorAll('.stack td:not([data-l])')) { let i = 0, p = c; while (p = p.previousElementSibling) i += p.colSpan; c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || ''; } }).observe(document.body, { childList: true, subtree: true });

const COL = { A: '#f2b632', B1: '#ff5a36', Balt: '#ff8fb3', sea: '#17324d', land: '#ebe4d2', coast: '#7f7563', water: '#1d5a8c' };
const st = { schema: 'literal', mode: 'seq', rot: 0, dirA: 180, daysA: 20, dirB: 180, waterB: 10, landB: 30, combine: 'and', resOrigin: 'ito', islandsHalf: false, naSide: false,
  liM: 76, seaKmDay: 15, landKmDay: 15, detour: 1.3, tolFrac: 0.2, tolDeg: 45, L: 30, restrict: 'none', fumiSite: 'umi', daifang: 'hh' };
const useLegs = Object.fromEntries(D.LI_LEGS.map(l => [l.id, l.use]));
const layers = { route: true, zone: true, cand: true, paleo: true, band: true, grat: true, modern: false };
let E = null, cal = null, fitv = null, res = null, sel = null, rings = [], overlay = null, focusLeg = null, focusPaleo = null, speeds = null, bk = '';
const LI = () => I.LANGS.indexOf(lang), BKC = '#0f7f6b';

// ---------- language
let lang = 'ja', t = I.make('ja');
const tr = o => (o == null ? '' : typeof o === 'string' ? o : o[lang] != null ? o[lang] : o.ja);
const DIRN = { ja: ['北', '北東', '東', '南東', '南', '南西', '西', '北西'], en: ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'], zh: ['北', '東北', '東', '東南', '南', '西南', '西', '西北'] };
const DIRT = { ja: ['北', '東北', '東', '東南', '南', '西南', '西', '西北'], en: DIRN.en, zh: DIRN.zh }; // as written in the text
const oct = d => Math.round((((d % 360) + 360) % 360) / 45) % 8;
const dirName = d => DIRN[lang][oct(d)], dirText = d => DIRT[lang][oct(d)];
const paren = s => (lang === 'en' ? ` (${s})` : `（${s}）`);
const dirFull = d => dirName(d) + paren(Math.round(((d % 360) + 360) % 360) + '°');
const num = x => (x == null || !isFinite(x) ? '—' : Math.round(x).toLocaleString(I.locale[lang]));
const km = x => (x == null || !isFinite(x) ? '—' : num(x) + ' km');
const n1 = x => (x == null || !isFinite(x) ? '—' : (Math.round(x * 10) / 10).toLocaleString(I.locale[lang]));
const sgn = x => (Math.round(x) > 0 ? '+' : Math.round(x) < 0 ? '−' : '±') + Math.abs(Math.round(x)) + '°';
const listSep = () => (lang === 'en' ? ', ' : '、'), dot = () => (lang === 'en' ? ' · ' : '・');
const mapFont = () => (lang === 'zh' ? '"Noto Serif TC","Songti TC",serif' : lang === 'en' ? '"Source Serif 4","Noto Serif JP",Georgia,serif' : '"Noto Serif JP","Hiragino Mincho ProN",serif');

function applyStatic() {
  document.documentElement.lang = I.htmlLang[lang];
  try { document.title = t('title').replace(/\s+/g, ' '); } catch (e) {}
  for (const el of $$('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of $$('[data-i18n-html]')) el.innerHTML = t(el.dataset.i18nHtml);
  for (const el of $$('[data-i18n-aria]')) el.setAttribute('aria-label', t(el.dataset.i18nAria));
  $('#map').setAttribute('aria-label', t('mapAria')); $('#langs').setAttribute('aria-label', t('langLabel'));
  $('#schemas').setAttribute('aria-label', t('hReading')); $('#sections').setAttribute('aria-label', t('navAria'));
  for (const b of $$('[data-lang]')) b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
  for (const s of $$('[data-dirs]')) { const v = s.value; s.innerHTML = [0, 45, 90, 135, 180, 225, 270, 315].map(d => `<option value="${d}">${esc(dirText(d))}</option>`).join(''); if (v) s.value = v; }
  $('#srclist').innerHTML = I.SOURCES.map(s => `<li>${s.url ? `<a href="${esc(s.url)}">${esc(s.cite)}</a>` : esc(s.cite)}<span class="d">${esc(s.desc[I.LANGS.indexOf(lang)])}</span></li>`).join('');
}
function setLang(l, save) {
  if (!I.LANGS.includes(l)) l = 'ja';
  lang = l; t = I.make(l);
  if (save) { try { localStorage.setItem('wa-lang', l); } catch (e) {} }
  applyStatic(); renderSchemas(); renderSeaChips(); renderBk(); syncControls();
  if (E) { renderCalib(); renderFuruta(); renderPaleo(); renderAll(); } else renderInverse();
  setHash(); loadFonts();
}
function setHash() { try { history.replaceState(null, '', '#' + (lang === 'ja' ? '' : lang + '-') + st.schema); } catch (e) {} }
function parseHash() {
  const m = /^(?:(ja|en|zh)-)?([a-z0-9]+)$/.exec(location.hash.slice(1)) || [];
  return { lang: m[1] || null, schema: D.SCHEMAS.some(s => s.id === m[2]) ? m[2] : null };
}
function loadFonts() { // canvas text does not trigger web-font loading by itself
  if (!document.fonts || !document.fonts.load) return;
  const sample = D.CANDIDATES.map(c => tr(c.name)).join('') + Object.values(D.SITES).map(s => tr(s.short)).join('') + t('mToma') + t('mQueen') + t('mQueenAlt') + t('mShuju') + t('mEast') + t('mKaiji') + t('mKuna') + D.PALEO.map(f => tr(f.name)).join('') + D.BOKOKU.names.map(tr).join('');
  Promise.all([document.fonts.load('700 14px ' + mapFont(), sample), document.fonts.load('500 13px ' + mapFont(), sample)]).then(() => draw()).catch(() => {});
}

// ---------- panel: schemas & controls
function renderSchemas() {
  $('#schemas').innerHTML = D.SCHEMAS.map(s => `<button role="radio" data-schema="${s.id}" aria-checked="${s.id === st.schema}"><b>${esc(tr(s.name))}</b><span class="mod" data-mod="${s.id}"></span><small>${esc(tr(s.tag))}</small></button>`).join('');
}
function applySchema(id) {
  const s = D.SCHEMAS.find(x => x.id === id) || D.SCHEMAS[0];
  st.schema = s.id;
  for (const [k, v] of Object.entries(s.set)) st[k] = v;
  if (st.rot === 'fit') st.rot = Math.round(fitv ? fitv.rot : -53);
  setHash(); syncControls(); schedule();
}
function schemaDirty() {
  const s = D.SCHEMAS.find(x => x.id === st.schema); if (!s) return false;
  return Object.entries(s.set).some(([k, v]) => (v === 'fit' ? Math.round(st[k]) !== Math.round(fitv ? fitv.rot : st[k]) : st[k] !== v));
}
function fmtParam(k) {
  const v = st[k];
  return { rot: sgn(v), liM: Math.round(v) + ' m', seaKmDay: v + ' ' + t('perDay'), landKmDay: v + ' ' + t('perDay'), detour: '×' + Number(v).toFixed(2),
    tolFrac: '±' + Math.round(v * 100) + '%', tolDeg: '±' + v + '°', L: v + ' km' }[k] || '';
}
function syncControls() {
  for (const el of $$('[data-k]')) {
    const k = el.dataset.k; el.value = String(st[k]);
    const o = $('#o-' + k); if (o) o.textContent = fmtParam(k);
  }
  for (const el of $$('[data-show]')) el.classList.toggle('hide', !el.dataset.show.split(' ').includes(st.mode));
  const naRow = $('#c-naSide').closest('.ctl'); naRow.classList.toggle('hide', st.mode !== 'residual' || st.resOrigin !== 'fumi');
  for (const b of $$('[data-schema]')) b.setAttribute('aria-checked', String(b.dataset.schema === st.schema));
  for (const m of $$('[data-mod]')) m.textContent = m.dataset.mod === st.schema && schemaDirty() ? t('modified') : '';
  $('#chip-rotfit').textContent = t('chRotFit', { v: fitv ? sgn(fitv.rot) : '' });
  $('#chip-lifit').textContent = t('chLiFit', { v: fitv ? Math.round(fitv.liM) : '' });
}
function renderSeaChips() {
  const items = [[10, '10']];
  if (speeds) { items.push([Math.round(speeds.v659), t('chSeaSaimei', { v: Math.round(speeds.v659) })]); items.push([Math.round(speeds.vEngi), t('chSeaEngi', { v: Math.round(speeds.vEngi) })]); }
  else items.push([15, '15']);
  items.push([25, '25'], [40, '40']);
  $('#chips-sea').innerHTML = items.map(([v, l]) => `<button data-set="seaKmDay=${v}">${esc(l)}</button>`).join('');
}

// ---------- map
const cv = $('#map'), ctx = cv.getContext('2d'), fig = $('#fig');
let W = 0, H = 0, dpr = 1;
const v = { lat: 34.6, lon: 131.5, s: 80 }, C0 = Math.cos(34 * R);
const px = (lat, lon) => [W / 2 + (lon - v.lon) * v.s * C0, H / 2 - (lat - v.lat) * v.s];
const unpx = (x, y) => [v.lat - (y - H / 2) / v.s, v.lon + (x - W / 2) / (v.s * C0)];
function fit(lat0, lat1, lon0, lon1) {
  v.lat = (lat0 + lat1) / 2; v.lon = (lon0 + lon1) / 2;
  v.s = Math.min(H / (lat1 - lat0), W / ((lon1 - lon0) * C0)) * 0.94; draw();
}
const VIEWS = { all: [29.5, 39.2, 122.5, 141.5], strait: [33.1, 35.6, 128.2, 131.0], kyushu: [30.8, 34.4, 128.6, 132.4], seto: [32.8, 36.0, 129.8, 136.6], kinai: [33.4, 35.9, 133.2, 137.4] };
function resize() {
  const r = fig.getBoundingClientRect(); dpr = window.devicePixelRatio || 1;
  const first = !W; W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  if (first) fit(...VIEWS.all); else draw();
}
const ro = new ResizeObserver(resize); ro.observe(fig);

function buildOverlay() {
  if (!E || !res) { overlay = null; return; }
  const c = document.createElement('canvas'); c.width = E.nx; c.height = E.ny;
  const g = c.getContext('2d'), img = g.createImageData(E.nx, E.ny), d = img.data;
  const paint = (z, hex) => {
    if (!z) return;
    const r = parseInt(hex.slice(1, 3), 16), gg = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    for (let i = 0; i < z.cells.length; i++) {
      const k = z.cells[i] * 4, a = Math.round(70 + 150 * Math.max(0, 1 - z.scores[i] / 2));
      if (d[k + 3] >= a) continue; d[k] = r; d[k + 1] = gg; d[k + 2] = b; d[k + 3] = a;
    }
  };
  for (const l of res.legs) paint(l.zone, l.id === 'A' ? COL.A : st.combine === 'or' && l.id === 'B2' ? COL.Balt : COL.B1);
  g.putImageData(img, 0, 0); overlay = c;
}

let hits = [];
function draw() {
  if (!W) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = COL.sea; ctx.fillRect(0, 0, W, H);
  hits = [];
  if (layers.grat) graticule();
  if (layers.band) kaijiBand();
  if (rings.length) {
    const p = new Path2D();
    const [la0, lo0] = unpx(0, H), [la1, lo1] = unpx(W, 0);
    for (const r of rings) {
      if (r.b[0] > la1 || r.b[1] < la0 || r.b[2] > lo1 || r.b[3] < lo0) continue;
      const a = r.a;
      for (let i = 0; i < a.length; i += 2) {
        const x = W / 2 + (a[i] - v.lon) * v.s * C0, y = H / 2 - (a[i + 1] - v.lat) * v.s;
        if (i) p.lineTo(x, y); else p.moveTo(x, y);
      }
      p.closePath();
    }
    ctx.fillStyle = COL.land; ctx.fill(p, 'evenodd');
    ctx.strokeStyle = COL.coast; ctx.lineWidth = 0.7; ctx.stroke(p);
  }
  if (layers.paleo) paleo();
  if (layers.zone && overlay) {
    const [x0, y0] = px(E.lat1, E.lon0);
    ctx.imageSmoothingEnabled = v.s < 120;
    ctx.drawImage(overlay, x0, y0, E.nx * E.res * v.s * C0, E.ny * E.res * v.s);
  }
  if (cal && layers.route) fixedRoute();
  if (res) computed();
  if (layers.modern) modern();
  sitesAndCands();
  bokoku();
  labels.flush();
}
function graticule() {
  const step = v.s > 600 ? 0.1 : v.s > 160 ? 0.5 : v.s > 50 ? 1 : 2;
  const [la0, lo0] = unpx(0, H), [la1, lo1] = unpx(W, 0), dg = step < 1 ? 1 : 0;
  ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 1; ctx.fillStyle = 'rgba(230,235,240,.45)'; ctx.font = '11px system-ui';
  ctx.beginPath();
  for (let lo = Math.ceil(lo0 / step) * step; lo <= lo1; lo += step) { const [x] = px(0, lo); ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let la = Math.ceil(la0 / step) * step; la <= la1; la += step) { const [, y] = px(la, 0); ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();
  for (let lo = Math.ceil(lo0 / step) * step; lo <= lo1; lo += step) { const [x] = px(0, lo); ctx.fillText(lo.toFixed(dg) + '°E', x + 3, H - 6); }
  for (let la = Math.ceil(la0 / step) * step; la <= la1; la += step) { const [, y] = px(la, 0); ctx.fillText(la.toFixed(dg) + '°N', W - 50, y - 3); }
}
function kaijiBand() {
  const S = D.SITES, [, y1] = px(S.kaiji.lat, 0), [, y2] = px(S.dongye.lat, 0), [x0] = px(0, S.kaiji.lon);
  ctx.save(); ctx.fillStyle = 'rgba(255,214,140,.10)'; ctx.fillRect(Math.max(0, x0), y1, W, y2 - y1);
  ctx.strokeStyle = 'rgba(255,214,140,.45)'; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(Math.max(0, x0), y1); ctx.lineTo(W, y1); ctx.moveTo(Math.max(0, x0), y2); ctx.lineTo(W, y2); ctx.stroke(); ctx.restore();
  const yy = Math.min(Math.max((y1 + y2) / 2, 16), H - 30);
  if (y2 > 0 && y1 < H) labels.add(t('mKaiji'), Math.max(x0, 0) + 8, yy, { gap: 0, color: '#ffd68c', halo: 'rgba(10,24,38,.8)', pri: 1, size: 13 });
}
function paleo() {
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (const f of D.PALEO) {
    const hot = focusPaleo === f.id;
    for (const p of f.parts) {
      ctx.beginPath();
      p.pts.forEach(([lo, la], i) => { const [x, y] = px(la, lo); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      if (p.closed) { ctx.closePath(); ctx.fillStyle = 'rgba(29,90,140,.20)'; ctx.fill(); }
      ctx.setLineDash([]); ctx.lineWidth = (hot ? 2.6 : 1.8) + 2; ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.stroke();
      ctx.setLineDash([6, 5]); ctx.lineWidth = hot ? 2.6 : 1.8; ctx.strokeStyle = COL.water; ctx.stroke();
    }
    if (v.s > 200 || hot) {
      const [x, y] = px(f.label[0], f.label[1]);
      labels.add(tr(f.name), x, y, { center: true, pri: hot ? 12 : 2, size: 12.5, color: '#134a78', halo: 'rgba(255,255,255,.92)' });
      hits.push({ x, y, r: 16, html: `<b>${esc(tr(f.name))}</b><br>${esc(tr(f.note))}<br><i>${esc(tr(f.basis))}</i>` });
    }
  }
  ctx.restore();
}
function smooth(pts) { // display only: soften the grid staircase
  if (pts.length < 5) return pts;
  const out = [pts[0]], n = pts.length;
  for (let i = 1; i < n - 1; i++) {
    let a = 0, b = 0, c = 0;
    for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) { a += pts[j][0]; b += pts[j][1]; c++; }
    out.push([a / c, b / c]);
  }
  out.push(pts[n - 1]); return out;
}
function polyline(pts, color, w, dash) {
  if (pts.length < 2) return;
  pts = smooth(pts);
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath(); pts.forEach((p, i) => { const [x, y] = px(p[0], p[1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
  if (dash) ctx.setLineDash(dash);
  ctx.strokeStyle = 'rgba(10,20,30,.55)'; ctx.lineWidth = w + 2.5; ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); ctx.restore();
}
function fixedRoute() {
  for (const l of cal.legs) {
    const hi = focusLeg === l.id;
    if (st.mode === 'radial' && (l.id === 'c_na' || l.id === 'c_fumi')) { polyline(l.path, 'rgba(255,255,255,.55)', 1.5, [3, 4]); continue; }
    if (st.mode === 'residual' && st.naSide && st.resOrigin === 'fumi' && l.id === 'c_na') { polyline(l.path, 'rgba(255,255,255,.55)', 1.5, [3, 4]); continue; }
    polyline(l.path, hi ? '#ffd68c' : '#ffffff', hi ? 3.5 : 1.8, l.kind === 'sea' ? [6, 5] : null);
  }
  for (const x of cal.transit) polyline(x.path, '#ffffff', 1.6, null);
}
function computed() {
  for (const l of res.legs) {
    const alt = st.combine === 'or' && l.id === 'B2';
    const col = l.id === 'A' ? COL.A : alt ? COL.Balt : COL.B1;
    const big = focusLeg === l.id || (focusLeg === 'B' && (l.id[0] === 'B' || l.id === 'R')) || (focusLeg === 'A' && l.id === 'A');
    polyline(l.path, col, big ? 4 : 2.6, l.kind === 'land' ? [2, 5] : null);
  }
  if (res.kuna) {
    const c = res.kuna, [x, y] = px(c.center[0], c.center[1]);
    const rpx = 220 * v.s / 110.574, a0 = (c.dir - c.half - 90) * R, a1 = (c.dir + c.half - 90) * R;
    ctx.save(); ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, rpx, a0, a1); ctx.closePath();
    ctx.fillStyle = 'rgba(157,140,255,.13)'; ctx.fill(); ctx.setLineDash([6, 5]); ctx.strokeStyle = focusLeg === 'kuna' ? '#ffffff' : '#b7a8ff'; ctx.lineWidth = 1.6; ctx.stroke(); ctx.restore();
    labels.add(t('mKuna'), x + Math.cos((c.dir - 90) * R) * rpx * 0.72, y + Math.sin((c.dir - 90) * R) * rpx * 0.72, { color: '#e3dcff', halo: 'rgba(20,16,50,.85)', pri: 2, size: 13, center: true });
  }
  const P = res.points;
  const dot = (p, col, label, r, pri, near) => {
    if (!p) return; const [x, y] = px(p[0], p[1]);
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#10161d'; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r + 3, 0, 7); ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.stroke();
    labels.add(label, x + r + 6, y, { gap: r + 6, pri, size: 15, bold: true, color: '#10161d', halo: '#fff' });
    hits.push({ x, y, r: r + 4, html: `<b>${esc(label)}</b><br>${esc(t('tipPoint', { lat: p[0].toFixed(2), lon: p[1].toFixed(2) }))}` + (near ? '<br>' + esc(t('tipNear', { name: tr(near.cand.name), km: km(near.km) })) : '') });
  };
  if (P.toma) dot(P.toma, COL.A, t('mToma'), 7, 9, res.nearT);
  if (P.queenAlt) dot(P.queenAlt, COL.Balt, t('mQueenAlt'), 7, 9, res.nearQAlt);
  if (P.queen) dot(P.queen, COL.B1, t('mQueen'), 8, 10, res.nearQ);
  const small = (p, label, note) => {
    if (!p) return; const [x, y] = px(p[0], p[1]);
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.strokeStyle = '#ffd68c'; ctx.lineWidth = 2; ctx.strokeRect(-4, -4, 8, 8); ctx.restore();
    labels.add(label, x + 9, y, { gap: 9, pri: 3, size: 12.5, color: '#ffe7b8', halo: 'rgba(10,24,38,.85)' });
    hits.push({ x, y, r: 8, html: `<b>${esc(label)}</b><br>${esc(note)}` });
  };
  small(P.shuju, t('mShuju'), t('tipShuju', { km: km(4000 * st.liM / 1000), li: Math.round(st.liM) }));
  small(P.east, t('mEast'), t('tipEast', { km: km(1000 * st.liM / 1000) }));
}
function sitesAndCands() {
  const S = D.SITES;
  const fixed = ['kuya', 'tsu', 'iki', 'matsura', 'ito', 'na'].map(k => S[k]).concat([E ? E.site('fumi', st) : S.fumi_umi, E ? E.site('daifang', st) : S.daifang_hh]);
  for (const s of fixed) {
    const [x, y] = px(s.lat, s.lon);
    ctx.beginPath(); ctx.arc(x, y, 4.5, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 1.8; ctx.strokeStyle = '#10161d'; ctx.stroke();
    labels.add(tr(s.short), x + 8, y, { gap: 8, pri: 6, size: 14, bold: true, color: '#10161d', halo: '#fff' });
    hits.push({ x, y, r: 7, html: `<b>${esc(tr(s.name))}</b><br>${esc(tr(s.sub))}` });
  }
  for (const k of ['kaiji', 'dongye']) {
    const s = S[k], [x, y] = px(s.lat, s.lon);
    ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fillStyle = '#ffd68c'; ctx.fill();
    labels.add(tr(s.short), x + 7, y, { gap: 7, pri: 5, size: 13, color: '#10161d', halo: '#fff' });
    hits.push({ x, y, r: 6, html: `<b>${esc(tr(s.name))}</b><br>${esc(tr(s.sub))}` });
  }
  if (!layers.cand) return;
  for (const c of D.CANDIDATES) {
    const [x, y] = px(c.lat, c.lon), isSel = sel === c;
    const col = c.k === 'Y' ? '#d2401f' : c.k === 'T' ? '#c98a10' : '#5a46c8', r = isSel ? 8 : 6;
    ctx.save(); ctx.translate(x, y); ctx.beginPath();
    if (c.k === 'Y') { ctx.moveTo(0, -r - 1); ctx.lineTo(r, 0); ctx.lineTo(0, r + 1); ctx.lineTo(-r, 0); }
    else if (c.k === 'T') { ctx.moveTo(0, -r); ctx.lineTo(r, r * 0.8); ctx.lineTo(-r, r * 0.8); }
    else ctx.rect(-r * 0.8, -r * 0.8, r * 1.6, r * 1.6);
    ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = isSel ? 3 : 2.2; ctx.strokeStyle = col; ctx.stroke();
    if (isSel) { ctx.beginPath(); ctx.arc(0, 0, r + 6, 0, 7); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.restore();
    if (isSel || v.s > 110 || (v.s > 70 && c.k === 'Y')) labels.add(tr(c.name), x + 9, y, { gap: 9, pri: isSel ? 11 : 4, size: 13, color: col, halo: '#fff', bold: true });
    hits.push({ x, y, r: 9, cand: c, html: `<b>${esc(tr(c.name))}</b> <span style="color:${col}">${esc(t('k' + c.k))}</span><br>${esc(tr(c.where))}${dot()}${esc(tr(D.SCHOOLS[c.school]))}<br>${esc(tr(c.who))}<br><i>${esc(t('tipClick'))}</i>` });
  }
}
function modern() {
  for (const [n, la, lo] of D.MODERN) {
    const [x, y] = px(la, lo);
    ctx.fillStyle = '#5d6b7a'; ctx.fillRect(x - 2, y - 2, 4, 4);
    labels.add(tr(n), x + 5, y + 10, { gap: 5, pri: 0, size: 11.5, color: '#3d4a58', halo: 'rgba(255,255,255,.85)' });
  }
}
// greedy label placement
const labels = {
  q: [],
  add(text, x, y, o) { this.q.push({ t: text, x, y, ...o }); },
  flush() {
    const placed = [], q = this.q.sort((a, b) => (b.pri || 0) - (a.pri || 0)); this.q = [];
    const fr = fig.getBoundingClientRect();
    for (const el of [$('#mapctl'), $('#legend')]) { // keep labels clear of the overlays
      const r = el.getBoundingClientRect(); if (r.width) placed.push({ x: r.left - fr.left, y: r.top - fr.top, w: r.width, h: r.height });
    }
    const fam = mapFont();
    for (const Lb of q) {
      ctx.font = `${Lb.bold ? 700 : 500} ${Lb.size || 13}px ${fam}`;
      const w = ctx.measureText(Lb.t).width, h = (Lb.size || 13) + 4, g = Lb.gap == null ? 8 : Lb.gap, mx = Lb.x - g;
      const opts = Lb.center ? [[Lb.x - w / 2, Lb.y - h / 2]] : [[Lb.x, Lb.y - h / 2], [mx - g - w, Lb.y - h / 2], [mx - w / 2, Lb.y - h - 6], [mx - w / 2, Lb.y + 6]];
      let pos = null;
      for (const [x, y] of opts) {
        if (x < 2 || y < 2 || x + w > W - 2 || y + h > H - 2) continue;
        if (placed.some(p => x < p.x + p.w && x + w > p.x && y < p.y + p.h && y + h > p.y)) continue;
        pos = [x, y]; break;
      }
      if (!pos) continue;
      placed.push({ x: pos[0], y: pos[1], w, h });
      ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.lineWidth = 3.5; ctx.strokeStyle = Lb.halo || '#fff'; ctx.strokeText(Lb.t, pos[0], pos[1] + h / 2);
      ctx.fillStyle = Lb.color || '#10161d'; ctx.fillText(Lb.t, pos[0], pos[1] + h / 2);
    }
  },
};

// interaction
const tip = $('#tip'); let drag = null; const ptrs = new Map();
function hitAt(x, y) { let best = null, bd = 1e9; for (const h of hits) { const d = Math.hypot(h.x - x, h.y - y); if (d < h.r + 3 && d - h.r < bd) { bd = d - h.r; best = h; } } return best; }
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.offsetX, e.offsetY]);
  if (ptrs.size === 1) drag = { x: e.offsetX, y: e.offsetY, lat: v.lat, lon: v.lon, moved: false };
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; drag = { pinch: Math.hypot(a[0] - b[0], a[1] - b[1]), s: v.s, moved: true }; }
});
cv.addEventListener('pointermove', e => {
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [e.offsetX, e.offsetY]);
  if (drag && drag.pinch && ptrs.size === 2) {
    const [a, b] = [...ptrs.values()]; v.s = Math.min(3000, Math.max(20, drag.s * Math.hypot(a[0] - b[0], a[1] - b[1]) / drag.pinch)); draw(); return;
  }
  if (drag && ptrs.size === 1) {
    const dx = e.offsetX - drag.x, dy = e.offsetY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) { drag.moved = true; cv.classList.add('drag'); tip.hidden = true; }
    if (drag.moved) { v.lon = drag.lon - dx / (v.s * C0); v.lat = drag.lat + dy / v.s; draw(); }
    return;
  }
  const h = hitAt(e.offsetX, e.offsetY);
  if (h) { tip.innerHTML = h.html; tip.hidden = false; const tw = tip.offsetWidth; tip.style.left = Math.max(4, Math.min(e.offsetX + 14, W - tw - 6)) + 'px'; tip.style.top = Math.max(4, Math.min(e.offsetY + 14, H - tip.offsetHeight - 6)) + 'px'; cv.style.cursor = h.cand ? 'pointer' : 'help'; }
  else { tip.hidden = true; cv.style.cursor = ''; }
});
const endPtr = e => {
  ptrs.delete(e.pointerId); cv.classList.remove('drag');
  if (drag && !drag.moved && !drag.pinch) { const h = hitAt(e.offsetX, e.offsetY); if (h && h.cand) selectCand(h.cand); }
  if (ptrs.size === 0) drag = null;
};
cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', endPtr);
cv.addEventListener('pointerleave', () => { if (!drag) tip.hidden = true; });
function zoomAt(f, x, y) {
  const [la, lo] = unpx(x, y); v.s = Math.min(3000, Math.max(20, v.s * f));
  v.lat = la + (y - H / 2) / v.s; v.lon = lo - (x - W / 2) / (v.s * C0); draw();
}
cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY); }, { passive: false });
cv.addEventListener('dblclick', e => zoomAt(1.8, e.offsetX, e.offsetY));
for (const b of $$('[data-view]')) b.addEventListener('click', () => { focusPaleo = null; fit(...VIEWS[b.dataset.view]); });
for (const b of $$('[data-zoom]')) b.addEventListener('click', () => zoomAt(+b.dataset.zoom, W / 2, H / 2));
for (const c of $$('[data-layer]')) c.addEventListener('change', () => { layers[c.dataset.layer] = c.checked; draw(); });
function fitPts(pts) {
  if (!pts.length) return;
  let a = 90, b = -90, c = 180, d = -180;
  for (const [la, lo] of pts) { a = Math.min(a, la); b = Math.max(b, la); c = Math.min(c, lo); d = Math.max(d, lo); }
  const pad = Math.max(0.35, (b - a) * 0.25, (d - c) * 0.15);
  fit(a - pad, b + pad, c - pad, d + pad);
}
function fitCore(pts) { // frame a scheme's main cluster when it is compact and the rest are far outliers; keep clear of the legend
  const med = a => { a = [...a].sort((x, y) => x - y); return a[a.length >> 1]; };
  const span = q => { const l = q.map(p => p[1]); return Math.max(...l) - Math.min(...l); };
  let use = pts;
  if (pts.length >= 6 && span(pts) > 6) {
    const c = [med(pts.map(p => p[0])), med(pts.map(p => p[1]))], d = pts.map(p => U.dist(c, p)), lim = Math.max(120, 2.5 * med(d));
    const core = pts.filter((p, k) => d[k] <= lim);
    if (core.length >= pts.length * 0.6 && span(core) < span(pts) * 0.5) use = core;
  }
  let a = 90, b = -90, c = 180, d = -180;
  for (const [la, lo] of use) { a = Math.min(a, la); b = Math.max(b, la); c = Math.min(c, lo); d = Math.max(d, lo); }
  const pad = Math.max(0.35, (b - a) * 0.25, (d - c) * 0.15), lg = $('#legend');
  let lat0 = a - pad;
  if (lg.open && H) { const f = Math.min(0.45, lg.getBoundingClientRect().height / H); lat0 -= (b + pad - lat0) * f / (1 - f); }
  fit(lat0, b + pad, c - pad, d + pad);
}
const toMap = () => fig.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });

// ---------- compute & render
let timer = 0;
function schedule() { clearTimeout(timer); timer = setTimeout(compute, 90); }
function compute() {
  if (!E) return;
  res = E.run({ ...st });
  buildOverlay(); renderAll();
}
function renderAll() { draw(); renderResult(); renderText(); renderCands(); renderInverse(); syncControls(); }
function totalKm() {
  const by = Object.fromEntries(cal.legs.map(l => [l.id, l.km])), trn = cal.transit.reduce((a, x) => a + x.km, 0);
  let base = by.c_daifang + by.c_tsu + by.c_iki + by.c_matsura + by.c_ito + trn;
  if (st.mode === 'seq' || (st.mode === 'residual' && st.resOrigin === 'fumi')) base += by.c_na + by.c_fumi;
  let legs = 0;
  for (const l of res.legs) {
    if (st.mode === 'radial' && l.id === 'A') continue;
    if (st.combine === 'or' && l.id === 'B2' && st.mode !== 'residual') continue;
    legs += l.len || 0;
  }
  return base + legs;
}
const legLabel = l => (l.id === 'A' ? t('legA') : l.id === 'R' ? t('legR', { rem: num(l.rem) }) : t('leg' + l.id + (st.combine === 'or' ? 'or' : 'and')));
function warnText(w) {
  const leg = legLabel(res.legs.find(l => l.id === w.id) || { id: w.id, rem: res.residual ? res.residual.rem : 0 });
  const p = { leg, dir: w.dir == null ? '' : dirFull(w.dir), tol: st.tolDeg, L: st.L, D: km(w.D), far: km(w.far) };
  const key = { seaStart: 'wSeaStart', seaNone: 'wSeaNone', seaShort: 'wSeaShort', landStart: 'wLandStart', landNone: 'wLandNone', landShort: 'wLandShort' }[w.code];
  let s = t(key, p);
  if (w.sub && w.code === 'seaShort') s += t('wSub'); if (w.sub && w.code === 'landShort') s += t('wSubFar');
  return s;
}
function renderResult() {
  if (!res) return;
  const s = D.SCHEMAS.find(x => x.id === st.schema), q = res.nearQ, items = [], allOk = res.legs.every(l => l.ok);
  let head = t('headNone');
  if (res.points.queen && q) head = allOk ? t('headOk', { name: esc(tr(q.cand.name)), km: km(q.km) }) : t('headNone') + `<small>${esc(t('headSub', { name: tr(q.cand.name), km: km(q.km) }))}</small>`;
  if (res.residual) items.push(t('resSub', { base: num(res.residual.base), rem: num(res.residual.rem) }) + (res.residual.rem > 0 ? t('resPos', { li: Math.round(st.liM), km: km(res.residual.rem * st.liM / 1000) }) : t('resZero')));
  for (const l of res.legs) {
    if (l.kind === 'none') continue;
    const what = l.kind === 'sea' ? t('whatSea', { d: l.days, v: st.seaKmDay }) : l.id === 'R' ? t('whatRes') : t('whatLand', { d: l.days, v: st.landKmDay });
    const dirs = l.dirStated === l.dir ? dirFull(l.dir) : t('dirsChanged', { a: dirText(l.dirStated), b: dirFull(l.dir) });
    items.push(t('legLine', { label: esc(legLabel(l)), dirs: esc(dirs), what: esc(what), km: km(l.D) }) + (l.ok ? '' : paren(`<span class="warn">${t('noSol')}</span>`)));
  }
  if (res.nearT) items.push(esc(t('nearT', { name: tr(res.nearT.cand.name), km: km(res.nearT.km) })));
  if (res.nearQAlt) items.push(esc(t('nearAlt', { name: tr(res.nearQAlt.cand.name), km: km(res.nearQAlt.km) })));
  if (res.kuna) items.push(esc(t('kunaLine', { dir: dirFull(res.kuna.dir), list: res.kunaIn.length ? res.kunaIn.map(x => tr(x.c.name) + ' ' + km(x.km)).join(listSep()) : t('kunaNone') })));
  if (res.points.queen) items.push(esc(t('totalLine', { km: km(totalKm()), li: Math.round(st.liM), a: km(12000 * st.liM / 1000), b: km(912), c: km(5208) })));
  $('#result').innerHTML = `<div class="head">${head}</div><ul>${items.map(x => `<li>${x}</li>`).join('')}</ul>`
    + res.warn.map(w => `<p class="warn">${esc(warnText(w))}</p>`).join('') + `<p class="note">${esc(s ? tr(s.note) : '')}</p>`;
}
function legNote(leg) {
  if (!res || !cal) return '';
  const Lg = id => res.legs.find(l => l.id === id), by = Object.fromEntries(cal.legs.map(l => [l.id, l]));
  const near = n => (n ? t('gNear', { name: esc(tr(n.cand.name)), km: km(n.km) }) : t('noSol'));
  if (by[leg]) {
    const c = by[leg];
    return t('gCal', { km: km(c.km), st: km(c.straight), m: num(c.mPerLi) }) + (c.off != null ? t('gCalDir', { dir: dirFull(c.actual), off: sgn(c.off) }) : '');
  }
  if (leg === 'A') {
    if (st.mode === 'residual') return t('gUnused');
    const a = Lg('A'); if (!a) return '';
    return t('gA', { from: t(st.mode === 'radial' ? 'gFromRad' : 'gFromSeq'), chg: oct(a.dir) !== oct(a.dirStated) ? t('gChg', { a: dirText(a.dirStated), b: dirName(a.dir) }) : '', d: a.days, km: km(a.D), near: res.points.toma && a.ok ? near(res.nearT) : t('noSol') });
  }
  if (leg === 'B') {
    if (st.mode === 'residual') {
      if (!res.residual) return '';
      const nq = res.nearQ ? t('gResNear', { name: esc(tr(res.nearQ.cand.name)) }) : '';
      return (res.residual.rem <= 0 ? t('gRes0', { base: num(res.residual.base) }) : t('gRes', { rem: num(res.residual.rem) })) + nq;
    }
    const parts = [];
    if (st.waterB) parts.push(t('gWater', { d: st.waterB, km: km(st.waterB * st.seaKmDay) }));
    if (st.landB) parts.push(t('gLand', { d: st.landB, km: km(st.landB * st.landKmDay) }));
    const ok = res.legs.filter(l => l.id[0] === 'B').every(l => l.ok) && res.points.queen;
    return parts.join(t(st.combine === 'or' ? 'gOr' : 'gAnd')) + t('gArrow') + (ok || st.combine === 'or' ? near(res.nearQ) : t('noSol'))
      + (res.nearQAlt ? t('gAlt', { name: esc(tr(res.nearQAlt.cand.name)) }) : '');
  }
  if (leg === 'kuna' && res.kuna) return t('gKuna', { dir: dirFull(res.kuna.dir), list: res.kunaIn.length ? res.kunaIn.map(x => `<b>${esc(tr(x.c.name))}</b>`).join(listSep()) : t('kunaNone') });
  if (leg === 'total' && res.points.queen) return t('gTotal', { km: km(totalKm()), m: num(totalKm() * 1000 / 12000) });
  if (leg === 'kaiji') return t('gKaiji');
  if (leg === 'east' && res.points.east) return t('gEast', { km: km(1000 * st.liM / 1000), li: Math.round(st.liM) });
  if (leg === 'shuju' && res.points.shuju) return t('gShuju', { km: km(4000 * st.liM / 1000) });
  return '';
}
function renderText() {
  $('#textrows').innerHTML = TEXT.map(r => {
    const note = r.leg ? legNote(r.leg) : '';
    const trl = lang === 'zh' ? '' : `<p class="trl">${esc(r[lang])}</p>`;
    const notes = r.notes && r.notes.length ? `<ul class="notes" aria-label="${esc(t('lblNotes'))}">${r.notes.map(n => `<li>${esc(tr(n))}</li>`).join('')}</ul>` : '';
    return `<div class="row${note ? ' live' : ''}" data-leg="${r.leg || ''}"><div><p class="src" lang="zh-Hant">${esc(r.t)}</p>${trl}${notes}</div><div class="gl">${note ? `<span class="glh">${esc(t('lblGloss'))}</span>${note}` : ''}</div></div>`;
  }).join('');
}
$('#textrows').addEventListener('click', e => {
  const row = e.target.closest('.row'); if (!row || !row.dataset.leg || !res) return;
  const leg = row.dataset.leg; focusLeg = leg; focusPaleo = null;
  let pts = [];
  const c = cal && cal.legs.find(l => l.id === leg), S = D.SITES;
  if (c) pts = c.path;
  else if (leg === 'A' || leg === 'B') pts = res.legs.filter(l => l.id[0] === leg || (leg === 'B' && l.id === 'R')).flatMap(l => (l.path.length ? l.path : [l.from]));
  else if (res.points.queen && ['kuna', 'shuju', 'east', 'total'].includes(leg)) pts = [res.points.queen, res.points.shuju, res.points.east].filter(Boolean);
  else if (leg === 'kaiji') pts = [[S.kaiji.lat, S.kaiji.lon], [S.dongye.lat, S.dongye.lon], [33.6, 130.4]];
  if (pts.length) fitPts(pts); else draw();
  toMap();
});

function renderCalib() {
  const rows = cal.legs.map(l => `<tr><td class="nm">${esc(tr(l.label))}</td><td class="n">${num(l.li)} ${t('uLi')}</td><td class="n">${km(l.km)}</td><td class="n">${km(l.straight)}</td><td class="n"><b>${num(l.mPerLi)}</b> m</td><td class="nw">${l.dir == null ? '—' : esc(dirText(l.dir))}</td><td class="nw">${esc(dirFull(l.actual))}</td><td class="n">${l.off == null ? '—' : sgn(l.off)}</td><td><input type="checkbox" data-use="${l.id}" ${useLegs[l.id] ? 'checked' : ''} aria-label="${esc(t('useAria'))}"></td></tr>`).join('');
  $('#caltab').innerHTML = `<thead><tr><th>${t('thLeg')}</th><th class="n">${t('thText')}</th><th class="n">${t('thRoute')}</th><th class="n">${t('thStraight')}</th><th class="n">${t('thPerLi')}</th><th>${t('thStated')}</th><th>${t('thActual')}</th><th class="n">${t('thOff')}</th><th>${t('thUse')}</th></tr></thead><tbody>${rows}</tbody>`;
  const list = cal.transit.map(x => `${t(x.id === 'tsu' ? 'trTsu' : 'trIki')} ${km(x.km)}`).join(lang === 'en' ? '; ' : '；');
  $('#fitbox').innerHTML = `<div><div class="big">${num(fitv.liM)} m <small>${esc(t('fitLi'))}</small></div></div><div><div class="big">${sgn(fitv.rot)} <small>${esc(t('fitRot'))}</small></div></div>
    <button id="use-li">${esc(t('btnUseLi'))}</button><button id="use-rot">${esc(t('btnUseRot'))}</button><div class="sub">${esc(t('fitNote', { list }))}</div>`;
  $('#isltab').innerHTML = `<thead><tr><th>${t('thIsland')}</th><th>${t('thText')}</th><th class="n">${t('thArea')}</th><th class="n">${t('thSide')}</th><th class="n">${t('thPerLi')}</th><th class="n">${t('thNS')}</th></tr></thead><tbody>` +
    cal.islands.map(x => `<tr><td class="nm">${esc(tr(D.SITES[x.id].short))}</td><td>${esc(t(x.li === 400 ? 'isl400' : 'isl300'))}</td><td class="n">${num(x.area)} km²</td><td class="n">${n1(x.side)} km</td><td class="n"><b>${num(x.mPerLi)}</b> m</td><td class="n">${n1(x.ns)} km</td></tr>`).join('') + '</tbody>';
  $('#speed').innerHTML = speeds ? t('speedNote', { km: km(speeds.km), v1: n1(speeds.vEngi), v2: n1(speeds.v659) }) : '';
  $('#use-li').onclick = () => { st.liM = Math.round(fitv.liM); syncControls(); schedule(); };
  $('#use-rot').onclick = () => { st.rot = Math.round(fitv.rot); syncControls(); schedule(); };
}
$('#caltab').addEventListener('change', e => {
  const id = e.target.dataset.use; if (!id) return;
  useLegs[id] = e.target.checked; fitv = E.fit(cal, useLegs); renderCalib(); syncControls();
});
function renderCands() {
  const Q = res && res.points.queen, T = res && res.points.toma;
  const kunaSet = new Set(res && res.kunaIn ? res.kunaIn.map(x => x.c) : []);
  const rel = c => (c.k === 'Y' ? (Q ? km(U.dist(Q, [c.lat, c.lon])) : '—') : c.k === 'T' ? (T ? km(U.dist(T, [c.lat, c.lon])) : '—') : t(kunaSet.has(c) ? 'inWedge' : 'outWedge'));
  $('#candtab').innerHTML = `<thead><tr><th>${t('thKind')}</th><th>${t('thSite')}</th><th>${t('thWhere')}</th><th>${t('thSchool')}</th><th>${t('thWho')}</th><th class="n">${t('thRel')}</th></tr></thead><tbody>` +
    D.CANDIDATES.map((c, i) => `<tr class="click" data-c="${i}"><td><span class="kind ${c.k}">${esc(t('k' + c.k + 's'))}</span></td><td class="nm">${esc(tr(c.name))}</td><td>${esc(tr(c.where))}</td><td>${esc(tr(D.SCHOOLS[c.school]))}</td><td>${esc(tr(c.who))}</td><td class="n">${rel(c)}</td></tr>`).join('') + '</tbody>';
}
$('#candtab').addEventListener('click', e => { const r = e.target.closest('tr[data-c]'); if (r) { selectCand(D.CANDIDATES[+r.dataset.c]); $('#inverse').scrollIntoView({ block: 'center' }); } });
function selectCand(c) { sel = c; renderInverse(); draw(); }
function renderInverse() {
  if (!sel || !E) { $('#inverse').innerHTML = `<h3>${esc(t('invTitle'))}</h3><p>${esc(t('invHint'))}</p>`; return; }
  const inv = E.inverse(sel, { ...st }), c = sel, rows = [];
  if (inv.seq) rows.push([t('invSeqL'), t('invSeq', { port: esc(tr(E.site('fumi', st).portName)), dir: dirFull(inv.seq.brg), rot: sgn(inv.seq.rot), sea: km(inv.seq.seaKm), days: st.daysA + st.waterB, v: n1(inv.seq.vSea), land: km(inv.seq.landKm), v30: n1(inv.seq.vLand30), v1: n1(inv.seq.vLand1) })]);
  if (inv.radial) rows.push([t('invRadL'), t('invRad', { dir: dirFull(inv.radial.brg), rot: sgn(inv.radial.rot), v: n1(inv.radial.vSea10), sea: km(inv.radial.seaKm) }) + (inv.radial.landKm != null ? t('invRadLand', { v30: n1(inv.radial.vLand30), land: km(inv.radial.landKm) }) : t('invRadNoLand'))]);
  if (inv.li) rows.push([t('invLiL'), inv.li.fromIto != null ? t('invLi', { a: num(inv.li.fromIto), b: num(inv.li.fromFumi), li: Math.round(st.liM) }) : t('invLiSea', { a: num(inv.li.straightIto), li: Math.round(st.liM) })]);
  $('#inverse').innerHTML = `<h3>${esc(t('invHead', { name: tr(c.name) }))}</h3><p style="font-size:13.5px">${esc(tr(c.where))}${dot()}${esc(tr(D.SCHOOLS[c.school]))}${dot()}${esc(tr(c.who))}</p><table>${rows.map(r => `<tr><td>${esc(r[0])}</td><td>${r[1]}</td></tr>`).join('')}</table>`;
}
function renderPaleo() {
  $('#paleotab').innerHTML = `<thead><tr><th>${t('thPlace')}</th><th>${t('thThen')}</th><th>${t('thBasis')}</th></tr></thead><tbody>` +
    D.PALEO.map(f => `<tr class="click" data-p="${f.id}"><td class="nm">${esc(tr(f.name))}</td><td>${esc(tr(f.note))}</td><td>${esc(tr(f.basis))}</td></tr>`).join('') + '</tbody>';
}
$('#paleotab').addEventListener('click', e => {
  const r = e.target.closest('tr[data-p]'); if (!r) return;
  const f = D.PALEO.find(x => x.id === r.dataset.p); focusPaleo = f.id; focusLeg = null;
  if (!layers.paleo) { layers.paleo = true; $('[data-layer=paleo]').checked = true; }
  fit(...f.view); toMap();
});
function renderFuruta() {
  const f = E.furuta(cal, st);
  const row = (name, x) => `<tr><td class="nm">${esc(name)}</td><td class="n">${km(x.water)}</td><td class="n"><b>${n1(x.water / 10)}</b> ${t('perDay')}</td><td class="n">${km(x.land)}</td><td class="n"><b>${n1(x.land / 30)}</b> ${t('perDay')}</td></tr>`;
  $('#furtab').innerHTML = `<thead><tr><th>${t('thWay')}</th><th class="n">${t('thWater')}</th><th class="n">${t('thNeed10')}</th><th class="n">${t('thLandR')}</th><th class="n">${t('thNeed30')}</th></tr></thead><tbody>${row(t('wayAllSea'), f.allSea)}${row(t('wayKorea'), f.koreaLand)}</tbody>`;
}


// ---------- outlying countries (旁國)
function bokoku() {
  if (!bk) return;
  const sc = D.BOKOKU.schemes[bk], pts = [];
  for (let n = 1; n <= 21; n++) { const it = sc.items[n]; if (it && it[3] != null) pts.push([n, it]); }
  ctx.save(); ctx.lineJoin = 'round';
  ctx.beginPath(); pts.forEach(([, it], j) => { const [x, y] = px(it[3], it[4]); if (j) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
  ctx.setLineDash([]); ctx.lineWidth = 3.4; ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.stroke();
  ctx.setLineDash([2, 5]); ctx.lineWidth = 1.6; ctx.strokeStyle = BKC; ctx.stroke(); ctx.setLineDash([]);
  ctx.font = '700 10.5px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [n, it] of pts) {
    const [x, y] = px(it[3], it[4]), r = 8.5;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = it[5] === 'k' ? '#ffffff' : BKC; ctx.fill();
    ctx.lineWidth = 1.8; ctx.strokeStyle = it[5] === 'k' ? BKC : '#ffffff'; if (it[5] === 'k') ctx.setLineDash([2.5, 2]); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = it[5] === 'k' ? BKC : '#ffffff'; ctx.fillText(String(n), x, y + 0.5);
    if (v.s > 150) labels.add(tr(D.BOKOKU.names[n - 1]), x + 12, y, { gap: 12, pri: 4.5, size: 12.5, color: '#0b5c4e', halo: 'rgba(255,255,255,.92)', bold: true });
    hits.push({ x, y, r: 10, html: `<b>${n}　${esc(tr(D.BOKOKU.names[n - 1]))}</b><br>${esc(tr(sc.name))}${lang === 'en' ? ': ' : '：'}${esc(it[LI()])}` + (it[5] === 'k' ? `<br><i>${esc(t('bkProv'))}</i>` : '') });
  }
  ctx.textAlign = 'start'; ctx.restore();
}
function renderBk() {
  const B = D.BOKOKU;
  $('#bk-sel').innerHTML = `<option value="">${esc(t('bkNone'))}</option>` + B.order.map(k => `<option value="${k}">${esc(tr(B.schemes[k].name))}</option>`).join('');
  $('#bk-sel').value = bk;
  const head = B.order.map(k => `<th><button data-bk="${k}" aria-pressed="${k === bk}" title="${esc(t('bkShow'))}">${esc(tr(B.schemes[k].name))}</button><small>${esc(tr(D.SCHOOLS[B.schemes[k].school]))}</small></th>`).join('');
  const rows = B.names.map((nm, i) => `<tr><td class="c"><i>${i + 1}</i>${esc(tr(nm))}</td>` + B.order.map(k => { const it = B.schemes[k].items[i + 1]; return `<td class="${it && it[3] == null ? 'unk' : ''}${k === bk ? ' on' : ''}">${it ? esc(it[LI()]) : ''}</td>`; }).join('') + '</tr>').join('');
  $('#bktab').innerHTML = `<thead><tr><th>${esc(t('thCountry'))}</th>${head}</tr></thead><tbody>${rows}</tbody>`;
}
function setBk(k, zoom) {
  bk = k && D.BOKOKU.schemes[k] ? k : '';
  renderBk();
  if (bk && zoom) {
    const pts = Object.values(D.BOKOKU.schemes[bk].items).filter(it => it[3] != null).map(it => [it[3], it[4]]);
    focusLeg = null; focusPaleo = null; fitCore(pts); toMap();
  } else draw();
}
$('#bk-sel').addEventListener('change', e => setBk(e.target.value, true));
$('#bktab').addEventListener('click', e => { const b = e.target.closest('[data-bk]'); if (b) setBk(b.dataset.bk === bk ? '' : b.dataset.bk, true); });

// ---------- controls
document.addEventListener('click', e => {
  const lb = e.target.closest('[data-lang]'); if (lb) { setLang(lb.dataset.lang, true); return; }
  const go = e.target.closest('[data-goto]'); if (go) { document.getElementById(go.dataset.goto).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); return; }
  const sb = e.target.closest('[data-schema]'); if (sb) { applySchema(sb.dataset.schema); return; }
  const ch = e.target.closest('[data-set]'); if (!ch) return;
  const [k, val] = ch.dataset.set.split('=');
  st[k] = val === 'fit' ? (k === 'rot' ? Math.round(fitv.rot) : Math.round(fitv.liM)) : +val;
  syncControls(); schedule();
});
for (const el of $$('[data-k]')) el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => {
  const k = el.dataset.k;
  st[k] = 'num' in el.dataset ? +el.value : 'bool' in el.dataset ? el.value === 'true' : el.value;
  if (k === 'daifang' || k === 'fumiSite') { cal = E.calib(st); fitv = E.fit(cal, useLegs); renderCalib(); renderFuruta(); }
  if (k === 'detour') renderFuruta();
  syncControls(); schedule();
});
$('#copy').addEventListener('click', async () => {
  const s = D.SCHEMAS.find(x => x.id === st.schema), btn = $('#copy');
  const lines = [`${t('title').replace(/\s+/g, ' ')}｜${tr(s.name)}${paren(tr(s.tag))}${schemaDirty() ? ' [' + t('modified') + ']' : ''}`,
    t('copyParams', { li: Math.round(st.liM), sea: st.seaKmDay, land: st.landKmDay, det: st.detour, rot: sgn(st.rot), tol: Math.round(st.tolFrac * 100), deg: st.tolDeg, L: st.L, route: $('#p-restrict').selectedOptions[0].textContent }),
    ...[...$('#result').querySelectorAll('.head,li,.warn')].map(x => '・' + x.textContent)];
  const text = lines.join('\n');
  try { await navigator.clipboard.writeText(text); btn.textContent = t('copied'); }
  catch (err) { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); btn.textContent = t('copied'); } catch (e2) { btn.textContent = t('copyFail'); } ta.remove(); }
  setTimeout(() => { btn.textContent = t('copy'); }, 1600);
});
$('#legend').addEventListener('toggle', () => draw());

// ---------- boot
{
  const h = parseHash(); let l = h.lang;
  if (!l) { try { l = localStorage.getItem('wa-lang'); } catch (e) {} }
  lang = I.LANGS.includes(l) ? l : 'ja'; t = I.make(lang);
  if (h.schema) st.schema = h.schema;
}
if (matchMedia('(max-width:600px)').matches) $('#legend').open = false;
applyStatic(); renderSchemas(); renderSeaChips(); renderBk(); syncControls(); renderInverse(); loadFonts();
(window.WaGeo ? Promise.resolve(window.WaGeo) : fetch('geo.json').then(r => r.json())).then(g => {
  const q = g.q;
  rings = g.rings.map(r => {
    const a = new Float32Array(r.length); let x = 0, y = 0; const b = [90, -90, 180, -180];
    for (let i = 0; i < r.length; i += 2) {
      x += r[i]; y += r[i + 1]; a[i] = x / q; a[i + 1] = y / q;
      b[0] = Math.min(b[0], a[i + 1]); b[1] = Math.max(b[1], a[i + 1]); b[2] = Math.min(b[2], a[i]); b[3] = Math.max(b[3], a[i]);
    }
    return { a, b };
  });
  E = new window.WaEngine(g, D);
  cal = E.calib(st); fitv = E.fit(cal, useLegs);
  st.liM = Math.round(fitv.liM);
  const S = D.SITES, d = E.seaDist(S.fumi_umi.port, S.naniwa.port, 30, 'none');
  if (isFinite(d)) speeds = { km: d, vEngi: d / 30, v659: d / 39 };
  renderSeaChips(); renderCalib(); renderFuruta(); renderPaleo();
  applySchema(st.schema);
}).catch(err => { $('#result').textContent = t('loadFail') + err.message; });
window.addEventListener('hashchange', () => {
  const h = parseHash();
  if (h.lang && h.lang !== lang) setLang(h.lang, false);
  if (E && h.schema && h.schema !== st.schema) applySchema(h.schema);
});
}
