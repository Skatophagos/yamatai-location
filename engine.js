/* 邪馬臺國道里推演 — routing engine.
   Grid of 0.025° land/sea cells; coastal sea routing and overland routing by Dijkstra;
   each 「方位＋日數／里數」 clause becomes a ring (distance band) cut by a bearing cone. */
(function (root) {
'use strict';
const KLAT = 110.574, KLON = 111.320, R = Math.PI / 180;
const DI = [0, 0, 1, -1, 1, 1, -1, -1], DJ = [1, -1, 0, 0, 1, -1, 1, -1];

function b64(s) {
  if (typeof atob === 'function') { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  return new Uint8Array(Buffer.from(s, 'base64'));
}
function bearing(a, b) { // a,b = [lat,lon]; degrees clockwise from north
  const y = (b[1] - a[1]) * KLON * Math.cos((a[0] + b[0]) / 2 * R), x = (b[0] - a[0]) * KLAT;
  return (Math.atan2(y, x) / R + 360) % 360;
}
function angDiff(a, b) { return ((a - b) % 360 + 540) % 360 - 180; }
function dist(a, b) {
  const y = (b[1] - a[1]) * KLON * Math.cos((a[0] + b[0]) / 2 * R), x = (b[0] - a[0]) * KLAT;
  return Math.hypot(x, y);
}
function dest(a, brg, km) {
  const dn = km * Math.cos(brg * R), de = km * Math.sin(brg * R);
  const lat = a[0] + dn / KLAT;
  return [lat, a[1] + de / (KLON * Math.cos((a[0] + lat) / 2 * R))];
}

class Heap {
  constructor(c) { this.k = new Float64Array(c); this.v = new Int32Array(c); this.n = 0; }
  push(key, val) {
    if (this.n >= this.k.length) { const k = new Float64Array(this.k.length * 2), v = new Int32Array(this.k.length * 2); k.set(this.k); v.set(this.v); this.k = k; this.v = v; }
    let i = this.n++; const K = this.k, V = this.v;
    while (i > 0) { const p = (i - 1) >> 1; if (K[p] <= key) break; K[i] = K[p]; V[i] = V[p]; i = p; }
    K[i] = key; V[i] = val;
  }
  pop() {
    const K = this.k, V = this.v, top = V[0]; this.top = K[0];
    const n = --this.n;
    if (n > 0) {
      const key = K[n], val = V[n]; let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= key) break; K[i] = K[c]; V[i] = V[c]; i = c; }
      K[i] = key; V[i] = val;
    }
    return top;
  }
}

// Barriers for route restrictions: polylines rasterised as impassable sea.
const BARRIERS = {
  // 僅瀨戶內：seal the San'in coast beyond 響灘, and the 豐予 / 紀淡 / 鳴門 exits
  seto: [[[34.36, 130.92], [34.75, 130.55], [35.35, 129.95]],
         [[33.25, 131.86], [33.30, 131.94], [33.345, 132.02]],
         [[34.31, 134.98], [34.24, 135.06], [34.19, 135.12]],
         [[34.26, 134.60], [34.22, 134.66]]],
  // 僅日本海：seal 關門, 豐予, 紀淡, 鳴門 and the run south along western Kyushu
  japansea: [[[33.93, 130.86], [33.97, 130.97], [33.95, 131.04]],
             [[33.25, 131.86], [33.30, 131.94], [33.345, 132.02]],
             [[34.31, 134.98], [34.24, 135.06], [34.19, 135.12]],
             [[34.26, 134.60], [34.22, 134.66]],
             [[33.20, 129.62], [33.05, 129.10], [32.85, 128.30], [32.70, 127.80]]],
};

function Engine(geo, data) {
  const g = geo.grid;
  this.geo = geo; this.data = data;
  this.lon0 = g.lon0; this.lat1 = g.lat1; this.res = g.res; this.nx = g.nx; this.ny = g.ny;
  const nx = g.nx, ny = g.ny, n = nx * ny; this.n = n;
  const bytes = b64(g.mask), land = new Uint8Array(n);
  for (let k = 0; k < n; k++) land[k] = (bytes[k >> 3] >> (7 - (k & 7))) & 1;
  this.land = land;
  this.latRow = new Float64Array(ny); this.dx = new Float64Array(ny); this.dd = new Float64Array(ny);
  this.dy = g.res * KLAT;
  for (let i = 0; i < ny; i++) {
    const lat = g.lat1 - (i + 0.5) * g.res; this.latRow[i] = lat;
    this.dx[i] = g.res * KLON * Math.cos(lat * R); this.dd[i] = Math.hypot(this.dx[i], this.dy);
  }
  this.lonCol = new Float64Array(nx);
  for (let j = 0; j < nx; j++) this.lonCol[j] = g.lon0 + (j + 0.5) * g.res;
  // coastal flags
  const coast = new Uint8Array(n), landEdge = new Uint8Array(n);
  for (let i = 0; i < ny; i++) for (let j = 0; j < nx; j++) {
    const k = i * nx + j;
    for (let d = 0; d < 8; d++) {
      const a = i + DI[d], b = j + DJ[d]; if (a < 0 || b < 0 || a >= ny || b >= nx) continue;
      if (land[a * nx + b] !== land[k]) { if (land[k]) landEdge[k] = 1; else coast[k] = 1; break; }
    }
  }
  this.coast = coast; this.landEdge = landEdge;
  const li = [], ci = []; for (let k = 0; k < n; k++) { if (land[k]) li.push(k); else if (coast[k]) ci.push(k); }
  this.landIdx = Int32Array.from(li); this.coastIdx = Int32Array.from(ci);
  // offshore distance (km) for sea cells
  const sea = new Uint8Array(n); for (let k = 0; k < n; k++) sea[k] = land[k] ? 0 : 1;
  const src = []; for (let k = 0; k < n; k++) if (coast[k]) src.push([k, 0.5 * this.dy]);
  this.off = this.dijkstra(sea, src, null).len;
  // land components (8-connected) and their areas, to tell islands from mainland
  const comp = new Int32Array(n).fill(-1), compArea = [];
  const stack = new Int32Array(n);
  for (let k0 = 0; k0 < n; k0++) {
    if (!land[k0] || comp[k0] >= 0) continue;
    const id = compArea.length; let top = 0, area = 0; stack[top++] = k0; comp[k0] = id;
    while (top) {
      const k = stack[--top], i = (k / nx) | 0, j = k - i * nx; area += this.dx[i] * this.dy;
      for (let d = 0; d < 8; d++) {
        const a = i + DI[d], b = j + DJ[d]; if (a < 0 || b < 0 || a >= ny || b >= nx) continue;
        const q = a * nx + b; if (land[q] && comp[q] < 0) { comp[q] = id; stack[top++] = q; }
      }
    }
    compArea.push(area);
  }
  this.comp = comp; this.compArea = compArea;
  this.barrier = {};
  for (const key in BARRIERS) {
    const m = new Uint8Array(n);
    for (const line of BARRIERS[key]) this.rasterLine(m, line);
    this.barrier[key] = m;
  }
  this.cache = new Map();
}
const P = Engine.prototype;

P.cell = function (lat, lon) {
  const i = Math.floor((this.lat1 - lat) / this.res), j = Math.floor((lon - this.lon0) / this.res);
  if (i < 0 || j < 0 || i >= this.ny || j >= this.nx) return -1;
  return i * this.nx + j;
};
P.ll = function (k) { const i = (k / this.nx) | 0; return [this.latRow[i], this.lonCol[k - i * this.nx]]; };
P.rasterLine = function (m, pts) {
  for (let s = 0; s + 1 < pts.length; s++) {
    const [a0, b0] = pts[s], [a1, b1] = pts[s + 1];
    const steps = Math.ceil(Math.max(Math.abs(a1 - a0), Math.abs(b1 - b0)) / (this.res / 4)) + 1;
    let prev = -1;
    for (let t = 0; t <= steps; t++) {
      const k = this.cell(a0 + (a1 - a0) * t / steps, b0 + (b1 - b0) * t / steps);
      if (k < 0) continue;
      m[k] = 1;
      if (prev >= 0 && prev !== k) { // close diagonal leaks
        const pi = (prev / this.nx) | 0, pj = prev % this.nx, ki = (k / this.nx) | 0, kj = k % this.nx;
        if (pi !== ki && pj !== kj) { m[pi * this.nx + kj] = 1; m[ki * this.nx + pj] = 1; }
      }
      prev = k;
    }
  }
};

// Generic Dijkstra. pass: Uint8Array of passable cells; src: [[k, len0]]; pen: per-cell cost multiplier or null.
P.dijkstra = function (pass, src, pen) {
  const { nx, ny, n } = this, dx = this.dx, dd = this.dd, dy = this.dy;
  const cost = new Float64Array(n).fill(Infinity), len = new Float32Array(n).fill(Infinity), pred = new Int32Array(n).fill(-1);
  const h = new Heap(1 << 16);
  for (const [k, l0] of src) { if (k < 0 || !pass[k]) continue; cost[k] = l0; len[k] = l0; h.push(l0, k); }
  while (h.n) {
    const k = h.pop(), ck = h.top; if (ck > cost[k]) continue;
    const i = (k / nx) | 0, j = k - i * nx;
    for (let d = 0; d < 8; d++) {
      const a = i + DI[d], b = j + DJ[d]; if (a < 0 || b < 0 || a >= ny || b >= nx) continue;
      const q = a * nx + b; if (!pass[q]) continue;
      if (d >= 4 && !pass[i * nx + b] && !pass[a * nx + j]) continue; // no squeezing through a corner
      const step = d < 2 ? dx[i] : d < 4 ? dy : dd[i];
      const c = ck + step * (pen ? pen[q] : 1);
      if (c < cost[q]) { cost[q] = c; len[q] = len[k] + step; pred[q] = k; h.push(c, q); }
    }
  }
  return { cost, len, pred };
};

P.seaPass = function (L, restrict) {
  const key = 'pass|' + L + '|' + restrict;
  if (this.cache.has(key)) return this.cache.get(key);
  const n = this.n, pass = new Uint8Array(n), pen = new Float32Array(n), bar = this.barrier[restrict];
  for (let k = 0; k < n; k++) {
    if (this.land[k] || this.off[k] > L || (bar && bar[k])) continue;
    pass[k] = 1; pen[k] = 1 + 0.25 * Math.min(1, this.off[k] / L); // mild preference for hugging the coast
  }
  const v = { pass, pen }; this.cache.set(key, v); return v;
};
P.landPass = function () {
  if (!this._landPass) this._landPass = this.land;
  return this._landPass;
};
// nearest passable cell to a point (spiral search)
P.snap = function (pt, pass, maxKm = 40) {
  const k0 = this.cell(pt[0], pt[1]); if (k0 >= 0 && pass[k0]) return k0;
  const i0 = Math.floor((this.lat1 - pt[0]) / this.res), j0 = Math.floor((pt[1] - this.lon0) / this.res);
  const rMax = Math.ceil(maxKm / (this.res * KLAT * 0.8));
  let best = -1, bd = Infinity;
  for (let r = 1; r <= rMax; r++) {
    for (let a = i0 - r; a <= i0 + r; a++) for (let b = j0 - r; b <= j0 + r; b++) {
      if (Math.max(Math.abs(a - i0), Math.abs(b - j0)) !== r || a < 0 || b < 0 || a >= this.ny || b >= this.nx) continue;
      const q = a * this.nx + b; if (!pass[q]) continue;
      const d = dist(pt, this.ll(q)); if (d < bd) { bd = d; best = q; }
    }
    if (best >= 0 && r * this.res * KLAT * 0.8 > bd) break;
  }
  return best;
};
P.memo = function (key, fn) {
  if (this.cache.has(key)) { const v = this.cache.get(key); this.cache.delete(key); this.cache.set(key, v); return v; }
  const v = fn(); this.cache.set(key, v);
  const runs = [...this.cache.keys()].filter(x => x.startsWith('run|'));
  if (runs.length > 10) this.cache.delete(runs[0]);
  return v;
};
P.seaFrom = function (cells, L, restrict) {
  const key = 'run|sea|' + cells.join(',') + '|' + L + '|' + restrict;
  return this.memo(key, () => { const { pass, pen } = this.seaPass(L, restrict); return this.dijkstra(pass, cells.map(k => [k, 0]), pen); });
};
P.landFrom = function (cells) {
  const key = 'run|land|' + cells.join(',');
  return this.memo(key, () => this.dijkstra(this.land, cells.map(k => [k, 0]), null));
};
P.path = function (r, k) {
  const out = []; let guard = 0;
  while (k >= 0 && guard++ < 1e6) { out.push(this.ll(k)); k = r.pred[k]; }
  return out.reverse();
};
// land cells around a coastal landing cell
P.landingCells = function (k) {
  const i = (k / this.nx) | 0, j = k - i * this.nx, out = [];
  for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) {
    if (a < 0 || b < 0 || a >= this.ny || b >= this.nx) continue;
    const q = a * this.nx + b; if (this.land[q]) out.push(q);
  }
  return out;
};

/* Ring ∩ cone. filter: 'coast' (sea cells touching land) or 'land'. */
P.coastArea = function (k) { // largest landmass touching a coastal sea cell
  const i = (k / this.nx) | 0, j = k - i * this.nx; let a = 0;
  for (let d = 0; d < 8; d++) {
    const p = i + DI[d], q = j + DJ[d]; if (p < 0 || q < 0 || p >= this.ny || q >= this.nx) continue;
    const c = this.comp[p * this.nx + q]; if (c >= 0) a = Math.max(a, this.compArea[c]);
  }
  return a;
};
P.zone = function (r, origin, D, tolFrac, dir, tolDeg, filter, scale, bigLand) {
  const nx = this.nx, idx = filter === 'land' ? this.landIdx : this.coastIdx;
  const lo = D * (1 - tolFrac), hi = D * (1 + tolFrac);
  const cells = [], scores = [];
  let best = -1, bs = Infinity, fb = -1, fbe = Infinity, far = -1, farLen = -1;
  for (let t = 0; t < idx.length; t++) {
    const k = idx[t], L = r.len[k] * scale; if (!(L < Infinity)) continue;
    const i = (k / nx) | 0, j = k - i * nx, lat = this.latRow[i];
    const dn = (lat - origin[0]) * KLAT, de = (this.lonCol[j] - origin[1]) * KLON * Math.cos((lat + origin[0]) / 2 * R);
    const ad = Math.abs(angDiff((Math.atan2(de, dn) / R + 360) % 360, dir));
    if (ad > tolDeg) continue;
    if (L > farLen) { farLen = L; far = k; }
    const e = Math.abs(L - D); if (e < fbe) { fbe = e; fb = k; }
    if (L < lo || L > hi) continue;
    let s = ((L - D) / (tolFrac * D || 1)) ** 2 + (ad / tolDeg) ** 2;
    if (bigLand && this.coastArea(k) < bigLand) s += 1.5; // a walk must follow: avoid landing on a small island
    cells.push(k); scores.push(s);
    if (s < bs) { bs = s; best = k; }
  }
  return { cells: Int32Array.from(cells), scores: Float32Array.from(scores), best, bestScore: bs, nearest: fb, nearestLen: fb >= 0 ? r.len[fb] * scale : null, farLen, far };
};

P.nearestCand = function (pt, kind) {
  let best = null, bd = Infinity;
  for (const c of this.data.CANDIDATES) {
    if (kind && c.k !== kind) continue;
    const d = dist(pt, [c.lat, c.lon]); if (d < bd) { bd = d; best = c; }
  }
  return best ? { cand: best, km: bd } : null;
};
P.site = function (id, st) {
  const S = this.data.SITES;
  if (id === 'daifang') return S[st && st.daifang === 'sl' ? 'daifang_sl' : 'daifang_hh'];
  if (id === 'fumi') return S[st && st.fumiSite === 'kaho' ? 'fumi_kaho' : 'fumi_umi'];
  return S[id];
};

/* Calibration from the consensus legs. */
P.calib = function (st) {
  const out = [];
  for (const leg of this.data.LI_LEGS) {
    const a = this.site(leg.from, st), b = this.site(leg.to, st);
    let km, path;
    if (leg.kind === 'sea') {
      const { pass } = this.seaPass(60, 'none');
      const s = this.snap(a.port || [a.lat, a.lon], pass), t = this.snap(b.port || [b.lat, b.lon], pass);
      const r = this.seaFrom([s], 60, 'none'); km = r.len[t]; path = this.path(r, t);
    } else {
      const s = this.snap([a.lat, a.lon], this.land), t = this.snap([b.lat, b.lon], this.land);
      const r = this.landFrom([s]); km = r.len[t]; path = this.path(r, t);
    }
    const actual = bearing([a.lat, a.lon], [b.lat, b.lon]);
    out.push({ ...leg, km, straight: dist([a.lat, a.lon], [b.lat, b.lon]), mPerLi: km * 1000 / leg.li, actual,
      off: leg.dir == null ? null : angDiff(actual, leg.dir), path });
  }
  const S = this.data.SITES, transit = [];
  if (!this._hop) { // land plus very narrow water (對馬 is two islands in the data, split at 万関瀬戸)
    this._hop = new Uint8Array(this.n);
    for (let k = 0; k < this.n; k++) this._hop[k] = this.land[k] || this.off[k] <= 3 ? 1 : 0;
  }
  for (const [a, b, id] of [['tsu_n', 'tsu_s', 'tsu'], ['iki_n', 'iki_s', 'iki']]) {
    const s0 = this.snap([S[a].lat, S[a].lon], this.land), t0 = this.snap([S[b].lat, S[b].lon], this.land);
    const r = this.dijkstra(this._hop, [[s0, 0]], null); transit.push({ id, km: r.len[t0], path: this.path(r, t0) });
  }
  const isl = this.geo.islands;
  const islands = [
    { id: 'tsu', li: 400, side: Math.sqrt(isl['對馬'].area_km2), area: isl['對馬'].area_km2, ns: isl['對馬'].ns_km },
    { id: 'iki', li: 300, side: Math.sqrt(isl['一支'].area_km2), area: isl['一支'].area_km2, ns: isl['一支'].ns_km },
  ].map(x => ({ ...x, mPerLi: x.side * 1000 / x.li }));
  return { legs: out, islands, transit };
};
P.fit = function (cal, use) {
  let km = 0, li = 0;
  for (const l of cal.legs) if (use[l.id]) { km += l.km; li += l.li; }
  const offs = cal.legs.filter(l => l.off != null);
  let sx = 0, sy = 0; for (const l of offs) { sx += Math.cos(l.off * R); sy += Math.sin(l.off * R); }
  return { liM: li ? km * 1000 / li : null, rot: Math.atan2(sy, sx) / R };
};

/* Run one reading. st holds text variables and physical parameters. */
P.run = function (st) {
  const res = { legs: [], warn: [], points: {} };
  const rot = st.rot;
  const sea = this.seaPass(st.L, st.restrict);
  const seaLeg = (id, fromPt, days, dirStated, bigLand) => {
    const s = this.snap(fromPt, sea.pass);
    if (s < 0) { res.warn.push({ code: 'seaStart', id }); return null; }
    const r = this.seaFrom([s], st.L, st.restrict), D = days * st.seaKmDay, dir = (dirStated + rot + 360) % 360;
    const z = this.zone(r, this.ll(s), D, st.tolFrac, dir, st.tolDeg, 'coast', 1, bigLand || 0);
    const end = z.best >= 0 ? z.best : z.nearest;
    const leg = { id, kind: 'sea', from: this.ll(s), D, dir, dirStated, days, zone: z, ok: z.best >= 0,
      end: end >= 0 ? this.ll(end) : null, endCell: end, len: end >= 0 ? r.len[end] : null, path: end >= 0 ? this.path(r, end) : [] };
    if (!leg.ok) res.warn.push({ code: z.farLen < 0 ? 'seaNone' : 'seaShort', id, dir, D, far: z.farLen, sub: end >= 0 });
    res.legs.push(leg); return leg;
  };
  const landLeg = (id, fromCells, origin, days, dirStated) => {
    if (!fromCells.length) { res.warn.push({ code: 'landStart', id }); return null; }
    const r = this.landFrom(fromCells), D = days * st.landKmDay, dir = (dirStated + rot + 360) % 360;
    const z = this.zone(r, origin, D, st.tolFrac, dir, st.tolDeg, 'land', st.detour);
    const end = z.best >= 0 ? z.best : z.nearest;
    const leg = { id, kind: 'land', from: origin, D, dir, dirStated, days, zone: z, ok: z.best >= 0,
      end: end >= 0 ? this.ll(end) : null, endCell: end, len: end >= 0 ? r.len[end] * st.detour : null, path: end >= 0 ? this.path(r, end) : [] };
    if (!leg.ok) res.warn.push({ code: z.farLen < 0 ? 'landNone' : 'landShort', id, dir, D, far: z.farLen, sub: end >= 0 });
    res.legs.push(leg); return leg;
  };

  const fumi = this.site('fumi', st), ito = this.site('ito', st);
  if (st.mode === 'seq' || st.mode === 'radial') {
    const o = st.mode === 'seq' ? fumi : ito;
    const port = o.port;
    const A = seaLeg('A', port, st.daysA, st.dirA);
    if (A && A.end) res.points.toma = A.end;
    let bFrom = st.mode === 'seq' ? (A && A.endCell >= 0 ? A : null) : { end: this.ll(this.snap(port, sea.pass)), endCell: this.snap(port, sea.pass) };
    if (bFrom) {
      if (st.combine === 'and') {
        let landStart = null, landOrigin = null;
        if (st.waterB > 0) {
          const B1 = seaLeg('B1', bFrom.end, st.waterB, st.dirB, st.landB > 0 ? 3000 : 0);
          if (B1 && B1.ok && st.landB > 0) this.jointLanding(B1, st, rot);
          if (B1 && B1.endCell >= 0) { landStart = this.landingCells(B1.endCell); landOrigin = B1.end; }
        } else if (st.mode === 'seq') { landStart = this.landingCells(bFrom.endCell); landOrigin = bFrom.end; }
        else { landStart = [this.snap([ito.lat, ito.lon], this.land)]; landOrigin = [ito.lat, ito.lon]; }
        if (landStart && st.landB > 0) {
          const B2 = landLeg('B2', landStart, landOrigin, st.landB, st.dirB);
          if (B2 && B2.end) res.points.queen = B2.end;
        } else if (landOrigin) res.points.queen = landOrigin;
      } else { // 'or': two alternatives
        const B1 = seaLeg('B1', bFrom.end, st.waterB, st.dirB);
        const lc = st.mode === 'seq' ? this.landingCells(bFrom.endCell) : [this.snap([ito.lat, ito.lon], this.land)];
        const lo = st.mode === 'seq' ? bFrom.end : [ito.lat, ito.lon];
        const B2 = landLeg('B2', lc, lo, st.landB, st.dirB);
        if (B1 && B1.end) res.points.queen = B1.end;
        if (B2 && B2.end) { res.points.queenAlt = B2.end; if (!res.points.queen) res.points.queen = B2.end; }
      }
    }
  } else if (st.mode === 'residual') {
    const o = st.resOrigin === 'fumi' ? fumi : ito;
    const base = (st.resOrigin === 'fumi' ? (st.naSide ? 10600 : 10700) : 10500) + (st.islandsHalf ? 1400 : 0);
    const rem = 12000 - base;
    res.residual = { base, rem, originKey: st.resOrigin === 'fumi' ? 'fumi' : 'ito' };
    const D = Math.max(0, rem) * st.liM / 1000;
    if (D < 8) {
      res.points.queen = [o.lat, o.lon];
      res.legs.push({ id: 'R', kind: 'none', from: [o.lat, o.lon], D, rem, ok: true, end: [o.lat, o.lon], path: [], zone: null });
    } else {
      const s = this.snap([o.lat, o.lon], this.land);
      const leg = landLeg('R', [s], [o.lat, o.lon], D / st.landKmDay, 180);
      if (leg) { leg.rem = rem; if (leg.end) res.points.queen = leg.end; }
    }
  }
  // derived clauses
  const Q = res.points.queen;
  if (Q) {
    res.kuna = { center: Q, dir: (180 + rot + 360) % 360, half: 45 };
    res.points.shuju = dest(Q, (180 + rot + 360) % 360, 4000 * st.liM / 1000);
    res.points.east = dest(Q, (90 + rot + 360) % 360, 1000 * st.liM / 1000);
    res.kunaIn = this.data.CANDIDATES.filter(c => c.k === 'K').map(c => {
      const p = [c.lat, c.lon]; return { c, km: dist(Q, p), ad: Math.abs(angDiff(bearing(Q, p), res.kuna.dir)) };
    }).filter(x => x.ad <= 45 && x.km < 400).sort((a, b) => a.km - b.km);
    res.nearQ = this.nearestCand(Q, 'Y');
    if (res.points.queenAlt) res.nearQAlt = this.nearestCand(res.points.queenAlt, 'Y');
  }
  if (res.points.toma) res.nearT = this.nearestCand(res.points.toma, 'T');
  return res;
};

/* Among the best-scoring water landings (spread ≥15 km apart), keep the one whose following walk fits best. */
P.jointLanding = function (leg, st, rot) {
  const z = leg.zone, order = [...z.cells.keys()].sort((a, b) => z.scores[a] - z.scores[b]);
  const picks = [];
  for (const t of order) {
    const k = z.cells[t], p = this.ll(k);
    if (picks.some(q => dist(q.p, p) < 15)) continue;
    picks.push({ k, p, s: z.scores[t] }); if (picks.length >= 10) break;
  }
  const D2 = st.landB * st.landKmDay, dir = (st.dirB + rot + 360) % 360;
  let best = null;
  for (const c of picks) {
    const lc = this.landingCells(c.k); if (!lc.length) continue;
    const r = this.landFrom(lc), z2 = this.zone(r, c.p, D2, st.tolFrac, dir, st.tolDeg, 'land', st.detour);
    const s2 = z2.best >= 0 ? z2.bestScore : 3 + Math.abs((z2.farLen > 0 ? z2.farLen : 0) - D2) / D2;
    if (!best || c.s + s2 < best.t) best = { k: c.k, t: c.s + s2 };
  }
  if (best && best.k !== leg.endCell) {
    const sea = this.seaPass(st.L, st.restrict), s0 = this.snap(leg.from, sea.pass), r = this.seaFrom([s0], st.L, st.restrict);
    leg.endCell = best.k; leg.end = this.ll(best.k); leg.len = r.len[best.k]; leg.path = this.path(r, best.k);
  }
};

P.seaDist = function (a, b, L, restrict) {
  const { pass } = this.seaPass(L, restrict), s = this.snap(a, pass), t = this.snap(b, pass);
  if (s < 0 || t < 0) return Infinity;
  return this.seaFrom([s], L, restrict).len[t];
};

/* 古田武彥: 水行十日陸行一月 as the whole 帶方郡→女王國 budget (帶方 at Seoul, 韓地陸行). */
P.furuta = function (cal, st) {
  const S = this.data.SITES, sl = S.daifang_sl, ky = S.kuya;
  const crossings = cal.legs.filter(l => ['c_tsu', 'c_iki', 'c_matsura'].includes(l.id)).reduce((a, l) => a + l.km, 0);
  const landJapan = cal.legs.filter(l => ['c_ito', 'c_na', 'c_fumi'].includes(l.id)).reduce((a, l) => a + l.km, 0)
    + cal.transit.reduce((a, t) => a + t.km, 0);
  const s0 = this.snap([sl.lat, sl.lon], this.land), t0 = this.snap([ky.lat, ky.lon], this.land);
  const rl = this.landFrom([s0]); const korea = rl.len[t0];
  const { pass } = this.seaPass(60, 'none');
  const rs = this.seaFrom([this.snap(sl.port, pass)], 60, 'none'); const coastal = rs.len[this.snap(ky.port, pass)];
  return {
    allSea: { water: coastal + crossings, land: landJapan },
    koreaLand: { water: crossings, land: korea * st.detour + landJapan, korea: korea * st.detour, koreaPath: this.path(rl, t0) },
  };
};

/* Inverse: what would it take to reach candidate c under each reading? */
P.inverse = function (c, st) {
  const T = [c.lat, c.lon], out = {};
  const sea = this.seaPass(st.L, st.restrict);
  const viaSea = (portPt) => {
    const s = this.snap(portPt, sea.pass); if (s < 0) return null;
    const r = this.seaFrom([s], st.L, st.restrict);
    // landing: coastal cell minimising sea length + overland remainder, within 80 km of T
    const i0 = Math.floor((this.lat1 - T[0]) / this.res), j0 = Math.floor((T[1] - this.lon0) / this.res), w = 36;
    let best = -1, bc = Infinity;
    for (let a = Math.max(0, i0 - w); a <= Math.min(this.ny - 1, i0 + w); a++)
      for (let b = Math.max(0, j0 - w); b <= Math.min(this.nx - 1, j0 + w); b++) {
        const q = a * this.nx + b; if (!this.coast[q] || !(r.len[q] < Infinity)) continue;
        const cost = dist(this.ll(q), T) + 0.02 * r.len[q]; if (cost < bc) { bc = cost; best = q; }
      }
    if (best < 0) return null;
    return { seaKm: r.len[best], landKm: dist(this.ll(best), T) * st.detour, brg: bearing(this.ll(s), T) };
  };
  const fumi = this.site('fumi', st), ito = this.site('ito', st);
  const seq = viaSea(fumi.port), rad = viaSea(ito.port);
  if (seq) out.seq = { ...seq, rot: angDiff(seq.brg, 180), vSea: seq.seaKm / (st.daysA + st.waterB), vLand30: seq.landKm / 30, vLand1: seq.landKm };
  if (rad) out.radial = { ...rad, rot: angDiff(rad.brg, 180), vSea10: rad.seaKm / st.waterB };
  const ls = this.snap([ito.lat, ito.lon], this.land), lt = this.snap(T, this.land);
  const lr = this.landFrom([ls]);
  const lkm = lt >= 0 && lr.len[lt] < Infinity ? lr.len[lt] * st.detour : null;
  if (out.radial) out.radial.landKm = lkm;
  if (lkm != null && out.radial) out.radial.vLand30 = lkm / 30;
  const fs = this.snap([fumi.lat, fumi.lon], this.land), fr = this.landFrom([fs]);
  const fkm = lt >= 0 && fr.len[lt] < Infinity ? fr.len[lt] * st.detour : null;
  out.li = {
    fromIto: lkm != null ? lkm * 1000 / st.liM : null,
    fromFumi: fkm != null ? fkm * 1000 / st.liM : null,
    straightIto: dist([ito.lat, ito.lon], T) * 1000 / st.liM,
  };
  return out;
};

function fmtDir(d) {
  const names = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];
  return names[Math.round(((d % 360) + 360) % 360 / 45) % 8] + `（${Math.round(d)}°）`;
}
Engine.util = { bearing, angDiff, dist, dest, fmtDir };
if (typeof module !== 'undefined' && module.exports) module.exports = Engine; else root.WaEngine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
