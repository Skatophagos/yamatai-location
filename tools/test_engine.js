/* Checks for the routing engine and the content files. Run:  node tools/test_engine.js */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const Engine = require(path.join(root, 'engine.js')), DATA = require(path.join(root, 'data.js'));
const TEXT = require(path.join(root, 'text.js')), I = require(path.join(root, 'i18n.js'));
const geo = JSON.parse(fs.readFileSync(path.join(root, 'geo.json'), 'utf8'));
let failed = 0;
const ok = (cond, msg) => { if (!cond) { failed++; console.log('FAIL', msg); } };

// 1. every interface string and every content string exists in all three languages
for (const [k, v] of Object.entries(I.S)) ok(Array.isArray(v) && v.length === 3 && v.every(x => typeof x === 'string' && x), 'i18n key ' + k);
const walk = (o, p) => {
  if (!o || typeof o !== 'object') return;
  if ('ja' in o && 'zh' in o) { for (const l of ['ja', 'en', 'zh']) ok(o[l], `${p} lacks ${l}`); return; }
  for (const [k, v] of Object.entries(o)) walk(v, p + '.' + k);
};
walk(DATA, 'data');
TEXT.forEach((r, i) => { ok(r.t && r.ja && r.en, `text[${i}] translation`); r.notes.forEach((n, j) => walk(n, `text[${i}].notes[${j}]`)); });
for (const sc of Object.values(DATA.BOKOKU.schemes)) for (const [n, it] of Object.entries(sc.items)) ok(it[0] && it[1] && it[2], 'bokoku ' + tr(sc.name) + ' ' + n);
function tr(o) { return o.ja; }

// 2. the sea network is connected where it should be
const E = new Engine(geo, DATA), S = DATA.SITES;
const d = E.seaDist(S.fumi_umi.port, S.naniwa.port, 30, 'none');
ok(d > 480 && d < 620, 'Hakata Bay to Naniwa by the coast: ' + d);
ok(!isFinite(E.seaDist(S.fumi_umi.port, S.naniwa.port, 30, 'japansea')), 'Sea-of-Japan restriction closes the Inland Sea');
ok(isFinite(E.seaDist(S.fumi_umi.port, [35.45, 132.65], 30, 'japansea')), 'Izumo reachable along the Sea of Japan');

// 3. calibration and every preset run
const base = { liM: 54, seaKmDay: 15, landKmDay: 15, detour: 1.3, tolFrac: 0.2, tolDeg: 45, L: 30, restrict: 'none', fumiSite: 'umi', daifang: 'hh', naSide: false, islandsHalf: false, resOrigin: 'ito' };
const cal = E.calib(base), fit = E.fit(cal, Object.fromEntries(DATA.LI_LEGS.map(l => [l.id, l.use])));
ok(cal.legs.every(l => isFinite(l.km)), 'all calibration legs measurable');
ok(fit.liM > 40 && fit.liM < 70, 'fitted li ' + fit.liM);
ok(fit.rot < -40 && fit.rot > -65, 'mean bearing offset ' + fit.rot);
console.log(`fitted li ${fit.liM.toFixed(1)} m, mean bearing offset ${fit.rot.toFixed(1)} deg, Hakata-Naniwa ${d.toFixed(0)} km`);
for (const s of DATA.SCHEMAS) {
  const st = { ...base, ...s.set }; if (st.rot === 'fit') st.rot = Math.round(fit.rot);
  const r = E.run(st), q = r.nearQ;
  console.log(s.id.padEnd(10), r.legs.map(l => l.id + (l.ok ? '' : '!')).join(' ').padEnd(12), q ? `Queen's country nearest ${q.cand.name.en} (${q.km.toFixed(0)} km)` : 'no solution');
  ok(r.legs.length > 0, 'preset ' + s.id + ' produced legs');
}
const fur = E.run({ ...base, ...DATA.SCHEMAS.find(s => s.id === 'furuta').set });
ok(fur.residual.base === 12000 && fur.residual.rem === 0, 'Furuta sum is 12,000 li');
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
