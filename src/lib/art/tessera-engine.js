/* eslint-disable */
/**
 * Tessera geometry and drawing engine (32 grids, symmetry tests, tile finishes),
 * copied from Tessera's viewer (SoulTrainAI/tessera viewer/tessera-viewer.html @ 2958c2b,
 * lines 93 up to FRAMES) by its author for ADApolis DRep card art. Keep it in step
 * with Tessera by re-copying that block; don't edit it here. Typed in tessera-engine.d.ts.
 */
let G = null, colors = null; const S = { paper: "#ffffff" };
const PHI = (1 + Math.sqrt(5)) / 2, S3 = Math.sqrt(3);
const W = 1000;
/* ================= tilings ================= */
function regPoly(cx, cy, m, R, a0) { const p = []; for (let k = 0; k < m; k++) { const a = a0 + 2 * Math.PI * k / m; p.push(cx + R * Math.cos(a), cy + R * Math.sin(a)); } return p; }
function lattice(a, b, R, cb) {
  const la = Math.hypot(a[0], a[1]), lb = Math.hypot(b[0], b[1]), det = Math.abs(a[0] * b[1] - a[1] * b[0]);
  const M = Math.ceil((R + la + lb) * Math.max(la, lb) / det) + 2;
  for (let j = -M; j <= M; j++) for (let i = -M; i <= M; i++) {
    const x = i * a[0] + j * b[0], y = i * a[1] + j * b[1];
    if (Math.hypot(x, y) <= R + 2 * (la + lb)) cb(x, y, i, j);
  }
}
/* equilateral triangles hiding between the given polygons: every 3 vertices that are pairwise one edge apart */
function cliqueTriangles(polys, t) {
  const verts = [], vmap = new Map(), key = (x, y) => Math.round(x * 1e4) + ":" + Math.round(y * 1e4);
  for (const p of polys) for (let k = 0; k < p.length; k += 2) { const kk = key(p[k], p[k + 1]); if (!vmap.has(kk)) { vmap.set(kk, verts.length); verts.push([p[k], p[k + 1]]); } }
  const bs = t * 1.01, grid = new Map(), gk = (x, y) => Math.floor(x / bs) + "," + Math.floor(y / bs);
  verts.forEach((v, i) => { const k = gk(v[0], v[1]); const l = grid.get(k); if (l) l.push(i); else grid.set(k, [i]); });
  const nb = verts.map(() => new Set());
  verts.forEach((v, i) => {
    const cx = Math.floor(v[0] / bs), cy = Math.floor(v[1] / bs);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const j of grid.get((cx + dx) + "," + (cy + dy)) || []) {
      if (j <= i) continue; const d = Math.hypot(verts[j][0] - v[0], verts[j][1] - v[1]);
      if (Math.abs(d - t) < 1e-6) { nb[i].add(j); nb[j].add(i); }
    }
  });
  const out = [];
  for (let i = 0; i < verts.length; i++) for (const j of nb[i]) { if (j <= i) continue; for (const k of nb[j]) { if (k <= j || !nb[i].has(k)) continue; out.push([verts[i][0], verts[i][1], verts[j][0], verts[j][1], verts[k][0], verts[k][1]]); } }
  return out;
}
function angleAt(p, k) {
  const m = p.length, a1 = Math.atan2(p[(k - 1 + m) % m] - p[k + 1], p[(k - 2 + m) % m] - p[k]), a2 = Math.atan2(p[(k + 3) % m] - p[k + 1], p[(k + 2) % m] - p[k]);
  let d = Math.abs(a1 - a2); if (d > Math.PI) d = 2 * Math.PI - d; return d;
}
/* dual tiling: one polygon per fully surrounded vertex, through the centers of the faces around it */
function dualOf(faces) {
  const key = (x, y) => Math.round(x * 1e4) + ":" + Math.round(y * 1e4), vm = new Map();
  for (const p of faces) {
    let cx = 0, cy = 0; const m = p.length / 2; for (let k = 0; k < p.length; k += 2) { cx += p[k]; cy += p[k + 1]; } cx /= m; cy /= m;
    for (let k = 0; k < p.length; k += 2) { const kk = key(p[k], p[k + 1]); let e = vm.get(kk); if (!e) { e = { x: p[k], y: p[k + 1], c: [], ang: 0 }; vm.set(kk, e); } e.c.push([cx, cy]); e.ang += angleAt(p, k); }
  }
  const out = [];
  for (const v of vm.values()) {
    if (Math.abs(v.ang - 2 * Math.PI) > 1e-6) continue;
    v.c.sort((a, b) => Math.atan2(a[1] - v.y, a[0] - v.x) - Math.atan2(b[1] - v.y, b[0] - v.x));
    out.push(v.c.flat());
  }
  return out;
}
/* unit-edge generators; each covers a disc of radius R */
const UNIT = {
  square(R) { const o = []; lattice([1, 0], [0, 1], R, (x, y) => o.push([x, y, x + 1, y, x + 1, y + 1, x, y + 1])); return o; },
  tri(R) {
    const o = [], h = S3 / 2;
    lattice([1, 0], [0.5, h], R, (x, y) => { o.push([x, y, x + 1, y, x + 0.5, y + h]); o.push([x + 0.5, y + h, x + 1.5, y + h, x + 1, y]); });
    return o;
  },
  hex(R) { const o = []; lattice([S3, 0], [S3 / 2, 1.5], R, (x, y) => o.push(regPoly(x, y, 6, 1, -Math.PI / 6))); return o; },
  rhombille(R) {
    const o = [];
    lattice([S3, 0], [S3 / 2, 1.5], R, (x, y) => {
      const v = (d) => [x + Math.cos(d * Math.PI / 180), y + Math.sin(d * Math.PI / 180)];
      for (const [a, b, c] of [[210, 270, 330], [330, 30, 90], [90, 150, 210]]) o.push([x, y, ...v(a), ...v(b), ...v(c)]);
    });
    return o;
  },
  kagome(R) {
    const o = [];
    lattice([2, 0], [1, S3], R, (x, y) => {
      o.push(regPoly(x, y, 6, 1, 0));
      o.push([x + 1, y, x + 0.5, y + S3 / 2, x + 1.5, y + S3 / 2]);
      o.push([x + 1.5, y + S3 / 2, x + 2.5, y + S3 / 2, x + 2, y + S3]);
    });
    return o;
  },
  octagons(R) {
    const o = [], d = 1 + Math.SQRT2, Ro = 1 / (2 * Math.sin(Math.PI / 8)), r = 1 / Math.SQRT2;
    lattice([d, 0], [0, d], R, (x, y) => { o.push(regPoly(x, y, 8, Ro, Math.PI / 8)); const sx = x + d / 2, sy = y + d / 2; o.push([sx + r, sy, sx, sy + r, sx - r, sy, sx, sy - r]); });
    return o;
  },
  snubsquare(R) {
    const sq = [], D = (1 + S3) / 2;
    lattice([D, 0], [0, D], R, (x, y, i, j) => sq.push(regPoly(x, y, 4, 1 / Math.SQRT2, Math.PI / 4 + (((i + j) & 1) ? -1 : 1) * Math.PI / 6)));
    return sq.concat(cliqueTriangles(sq, 1));
  },
  mosaic(R) {
    const D = 1 + S3, hex = [], sqs = [];
    lattice([D, 0], [D / 2, D * S3 / 2], R, (x, y) => {
      hex.push(regPoly(x, y, 6, 1, Math.PI / 6));
      for (const ang of [0, 60, 120]) {
        const a = ang * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), mx = x + c * (S3 / 2 + 0.5), my = y + s * (S3 / 2 + 0.5);
        sqs.push([mx - c / 2 - s / 2, my - s / 2 + c / 2, mx + c / 2 - s / 2, my + s / 2 + c / 2, mx + c / 2 + s / 2, my + s / 2 - c / 2, mx - c / 2 + s / 2, my - s / 2 - c / 2]);
      }
    });
    const base = hex.concat(sqs);
    return base.concat(cliqueTriangles(base, 1));
  },
  dodecagons(R) {
    const D = 2 + S3, Rd = 1 / (2 * Math.sin(Math.PI / 12)), dd = [];
    lattice([D, 0], [D / 2, D * S3 / 2], R, (x, y) => dd.push(regPoly(x, y, 12, Rd, Math.PI / 12)));
    return dd.concat(cliqueTriangles(dd, 1));
  },
  rows(R) {
    const o = [], h = S3 / 2, P = 1 + h;
    lattice([1, 0], [0.5, P], R, (x, y) => {
      o.push([x, y, x + 1, y, x + 1, y + 1, x, y + 1]);
      o.push([x, y + 1, x + 1, y + 1, x + 0.5, y + 1 + h]);
      o.push([x + 1, y + 1, x + 1.5, y + 1 + h, x + 0.5, y + 1 + h]);
    });
    return o;
  },
  kites(R) {
    const o = [];
    lattice([S3, 0], [S3 / 2, 1.5], R, (x, y) => {
      const v = [], m = [];
      for (let k = 0; k < 6; k++) { const a = (60 * k - 30) * Math.PI / 180; v.push([x + Math.cos(a), y + Math.sin(a)]); }
      for (let k = 0; k < 6; k++) m.push([(v[k][0] + v[(k + 1) % 6][0]) / 2, (v[k][1] + v[(k + 1) % 6][1]) / 2]);
      for (let k = 0; k < 6; k++) o.push([x, y, ...m[(k + 5) % 6], ...v[k], ...m[k]]);
    });
    return o;
  },
  florets(R) {
    const D = Math.sqrt(7), th = Math.atan2(S3, 5), hex = [];
    lattice([D * Math.cos(th), D * Math.sin(th)], [D * Math.cos(th + Math.PI / 3), D * Math.sin(th + Math.PI / 3)], R + 4, (x, y) => hex.push(regPoly(x, y, 6, 1, 0)));
    return dualOf(hex.concat(cliqueTriangles(hex, 1)));
  },
  /* Flower of Life: unit circles on a triangular lattice. They cut the plane into a petal on every
     lattice edge and a curved triangle in every lattice triangle (arcs as short straight runs). */
  flower(R) {
    const o = [], h = S3 / 2, K = 8;
    const arc = (c, P, Q) => {
      const a0 = Math.atan2(P[1] - c[1], P[0] - c[0]); let d = Math.atan2(Q[1] - c[1], Q[0] - c[0]) - a0;
      while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      const out = []; for (let k = 1; k < K; k++) { const a = a0 + d * k / K; out.push(c[0] + Math.cos(a), c[1] + Math.sin(a)); } return out;
    };
    const far = (A, B, C) => [A[0] + B[0] - C[0], A[1] + B[1] - C[1]]; // centre of the circle whose arc A->B bulges toward C
    const curvedTri = (A, B, C) => o.push([...A, ...arc(far(A, B, C), A, B), ...B, ...arc(far(B, C, A), B, C), ...C, ...arc(far(C, A, B), C, A)]);
    const petal = (P, Q) => {
      const mx = (P[0] + Q[0]) / 2, my = (P[1] + Q[1]) / 2, nx = -(Q[1] - P[1]) * h, ny = (Q[0] - P[0]) * h;
      const R1 = [mx + nx, my + ny], R2 = [mx - nx, my - ny];
      o.push([...P, ...arc(R1, P, Q), ...Q, ...arc(R2, Q, P)]);
    };
    lattice([1, 0], [0.5, h], R, (x, y) => {
      const p0 = [x, y], p1 = [x + 1, y], p2 = [x + 0.5, y + h], p3 = [x + 1.5, y + h];
      curvedTri(p0, p1, p2); curvedTri(p2, p1, p3);
      petal(p0, p1); petal(p0, p2); petal(p0, [x - 0.5, y + h]);
    });
    return o;
  },
  cairo(R) {
    const u = 1, L = 0.5486, o = [];
    const ends = (i, j) => { const cx = i + .5, cy = j + .5; return ((i + j) & 1) === 0 ? { a: [cx - L / 2, cy], b: [cx + L / 2, cy], h: true } : { a: [cx, cy - L / 2], b: [cx, cy + L / 2], h: false }; };
    const pent = (A, C1, E1, E2, C2) => o.push([A[0], A[1], C1[0], C1[1], E1[0], E1[1], E2[0], E2[1], C2[0], C2[1]]);
    const M = Math.ceil(R) + 2;
    for (let j = -M; j <= M; j++) for (let i = -M; i <= M; i++) {
      const e = ends(i, j), x0 = i * u, x1 = x0 + u, y0 = j * u, y1 = y0 + u;
      if (e.h) { const r = ends(i + 1, j), l = ends(i - 1, j); pent(e.b, [x1, y0], r.a, r.b, [x1, y1]); pent(e.a, [x0, y0], l.a, l.b, [x0, y1]); }
      else { const t = ends(i, j - 1), b = ends(i, j + 1); pent(e.a, [x0, y0], t.a, t.b, [x1, y0]); pent(e.b, [x0, y1], b.a, b.b, [x1, y1]); }
    }
    return o;
  }
};
UNIT.snubhex = function (R) {
  // 3.3.3.3.6: the hexagons the Florets grid is built from, with every unit triangle between them
  const D = Math.sqrt(7), th = Math.atan2(S3, 5), hex = [];
  lattice([D * Math.cos(th), D * Math.sin(th)], [D * Math.cos(th + Math.PI / 3), D * Math.sin(th + Math.PI / 3)], R, (x, y) => hex.push(regPoly(x, y, 6, 1, 0)));
  return hex.concat(cliqueTriangles(hex, 1));
};
UNIT.trunctri = function (R) {
  // 4.6.12: dodecagons on a triangular lattice, a square between each pair, a hexagon in each triangle of three
  const a12 = (2 + S3) / 2, D = 2 * a12 + 1, Rd = 1 / (2 * Math.sin(Math.PI / 12)), o = [];
  lattice([D, 0], [D / 2, D * S3 / 2], R, (x, y) => {
    o.push(regPoly(x, y, 12, Rd, Math.PI / 12));
    for (const ang of [0, 60, 120]) { const a = ang * Math.PI / 180, mx = x + Math.cos(a) * D / 2, my = y + Math.sin(a) * D / 2; o.push(regPoly(mx, my, 4, Math.SQRT1_2, a + Math.PI / 4)); }
    // hexagons at the centre of each up and down triangle of dodecagons
    for (const [ux, uy] of [[D / 2, D * S3 / 6], [D, D * S3 / 3]]) o.push(regPoly(x + ux, y + uy, 6, 1, 0));
  });
  return o;
};
UNIT.bricks = function (R) {
  const o = []; lattice([2, 0], [1, 1], R, (x, y) => o.push([x, y, x + 2, y, x + 2, y + 1, x, y + 1])); return o;
};
UNIT.basket = function (R) {
  // 2x2 blocks of two bricks, turning a quarter each step like a woven basket
  const o = []; lattice([2, 0], [0, 2], R, (x, y, i, j) => {
    if ((i + j) & 1) { o.push([x, y, x + 1, y, x + 1, y + 2, x, y + 2]); o.push([x + 1, y, x + 2, y, x + 2, y + 2, x + 1, y + 2]); }
    else { o.push([x, y, x + 2, y, x + 2, y + 1, x, y + 1]); o.push([x, y + 1, x + 2, y + 1, x + 2, y + 2, x, y + 2]); }
  }); return o;
};
UNIT.herring = function (R) {
  // herringbone: a flat brick and a standing brick, repeating up the diagonal
  const o = []; lattice([1, 1], [2, -2], R, (x, y) => { o.push([x, y, x + 2, y, x + 2, y + 1, x, y + 1]); o.push([x + 2, y - 1, x + 3, y - 1, x + 3, y + 1, x + 2, y + 1]); }); return o;
};
UNIT.arrows = function (R) {
  // chevrons that nest inside each other: rows of arrows pointing up
  const o = []; lattice([2, 0], [0, 1], R, (x, y) => o.push([x, y, x + 1, y + 1, x + 2, y, x + 2, y + 1, x + 1, y + 2, x, y + 1])); return o;
};
/*! The hat: an aperiodic monotile (Smith, Myers, Kaplan & Goodman-Strauss, 2023). The metatile substitution
   below is adapted from Craig S. Kaplan's hatviz, https://github.com/isohedral/hatviz, under this license:
   Copyright (c) 2023, Craig S. Kaplan. All rights reserved.
   Redistribution and use in source and binary forms, with or without modification, are permitted provided that the
   following conditions are met: 1. Redistributions of source code must retain the above copyright notice, this list
   of conditions and the following disclaimer. 2. Redistributions in binary form must reproduce the above copyright
   notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided
   with the distribution. 3. Neither the name of the copyright holder nor the names of its contributors may be used
   to endorse or promote products derived from this software without specific prior written permission.
   THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES,
   INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
   DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
   SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
   SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY,
   WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE
   USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE. */
const HAT = (() => {
  const hr3 = S3 / 2, pt = (x, y) => ({ x, y }), hexPt = (x, y) => pt(x + 0.5 * y, hr3 * y);
  const inv = (T) => { const d = T[0] * T[4] - T[1] * T[3]; return [T[4] / d, -T[1] / d, (T[1] * T[5] - T[2] * T[4]) / d, -T[3] / d, T[0] / d, (T[2] * T[3] - T[0] * T[5]) / d]; };
  const mul = (A, B) => [A[0] * B[0] + A[1] * B[3], A[0] * B[1] + A[1] * B[4], A[0] * B[2] + A[1] * B[5] + A[2], A[3] * B[0] + A[4] * B[3], A[3] * B[1] + A[4] * B[4], A[3] * B[2] + A[4] * B[5] + A[5]];
  const padd = (p, q) => pt(p.x + q.x, p.y + q.y), psub = (p, q) => pt(p.x - q.x, p.y - q.y);
  const trot = (a) => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0], ttrans = (x, y) => [1, 0, x, 0, 1, y];
  const rotAbout = (p, a) => mul(ttrans(p.x, p.y), mul(trot(a), ttrans(-p.x, -p.y)));
  const tp = (M, P) => pt(M[0] * P.x + M[1] * P.y + M[2], M[3] * P.x + M[4] * P.y + M[5]);
  const seg = (p, q) => [q.x - p.x, p.y - q.y, p.x, q.y - p.y, q.x - p.x, p.y];
  const two = (p1, q1, p2, q2) => mul(seg(p2, q2), inv(seg(p1, q1)));
  const isect = (p1, q1, p2, q2) => { const d = (q2.y - p2.y) * (q1.x - p1.x) - (q2.x - p2.x) * (q1.y - p1.y), u = ((q2.x - p2.x) * (p1.y - p2.y) - (q2.y - p2.y) * (p1.x - p2.x)) / d; return pt(p1.x + u * (q1.x - p1.x), p1.y + u * (q1.y - p1.y)); };
  const ident = [1, 0, 0, 0, 1, 0];
  const outline = [hexPt(0, 0), hexPt(-1, -1), hexPt(0, -2), hexPt(2, -2), hexPt(2, -1), hexPt(4, -2), hexPt(5, -1), hexPt(4, 0), hexPt(3, 0), hexPt(2, 2), hexPt(0, 3), hexPt(0, 2), hexPt(-1, 2)];
  const HATT = { hat: true };
  const meta = (shape) => ({ shape, children: [] });
  const add = (m, T, g) => m.children.push({ T, g });
  const ev = (m, n, i) => tp(m.children[n].T, m.children[n].g.shape[i]);
  const recentre = (m) => { let cx = 0, cy = 0; for (const p of m.shape) { cx += p.x; cy += p.y; } cx /= m.shape.length; cy /= m.shape.length; m.shape = m.shape.map((p) => pt(p.x - cx, p.y - cy)); const M = ttrans(-cx, -cy); for (const c of m.children) c.T = mul(M, c.T); };
  const Hm = meta([pt(0, 0), pt(4, 0), pt(4.5, hr3), pt(2.5, 5 * hr3), pt(1.5, 5 * hr3), pt(-0.5, hr3)]);
  add(Hm, two(outline[5], outline[7], Hm.shape[5], Hm.shape[0]), HATT); add(Hm, two(outline[9], outline[11], Hm.shape[1], Hm.shape[2]), HATT);
  add(Hm, two(outline[5], outline[7], Hm.shape[3], Hm.shape[4]), HATT); add(Hm, mul(ttrans(2.5, hr3), mul([-0.5, -hr3, 0, hr3, -0.5, 0], [0.5, 0, 0, 0, -0.5, 0])), HATT);
  const Tm = meta([pt(0, 0), pt(3, 0), pt(1.5, 3 * hr3)]); add(Tm, [0.5, 0, 0.5, 0, 0.5, hr3], HATT);
  const Pm = meta([pt(0, 0), pt(4, 0), pt(3, 2 * hr3), pt(-1, 2 * hr3)]); add(Pm, [0.5, 0, 1.5, 0, 0.5, hr3], HATT); add(Pm, mul(ttrans(0, 2 * hr3), mul([0.5, hr3, 0, -hr3, 0.5, 0], [0.5, 0, 0, 0, 0.5, 0])), HATT);
  const Fm = meta([pt(0, 0), pt(3, 0), pt(3.5, hr3), pt(3, 2 * hr3), pt(-1, 2 * hr3)]); add(Fm, [0.5, 0, 1.5, 0, 0.5, hr3], HATT); add(Fm, mul(ttrans(0, 2 * hr3), mul([0.5, hr3, 0, -hr3, 0.5, 0], [0.5, 0, 0, 0, 0.5, 0])), HATT);
  const RULES = [["H"], [0, 0, "P", 2], [1, 0, "H", 2], [2, 0, "P", 2], [3, 0, "H", 2], [4, 4, "P", 2], [0, 4, "F", 3], [2, 4, "F", 3], [4, 1, 3, 2, "F", 0], [8, 3, "H", 0], [9, 2, "P", 0], [10, 2, "H", 0], [11, 4, "P", 2], [12, 0, "H", 2], [13, 0, "F", 3], [14, 2, "F", 1], [15, 3, "H", 4], [8, 2, "F", 1], [17, 3, "H", 0], [18, 2, "P", 0], [19, 2, "H", 2], [20, 4, "F", 3], [20, 0, "P", 2], [22, 0, "H", 2], [23, 4, "F", 3], [23, 0, "F", 3], [16, 0, "P", 2], [9, 4, 0, 2, "T", 2], [4, 0, "F", 3]];
  function patch(H, T, P, F) {
    const ret = meta([]), sh = { H, T, P, F };
    for (const r of RULES) {
      if (r.length === 1) add(ret, ident, sh[r[0]]);
      else if (r.length === 4) { const c = ret.children[r[0]], poly = c.g.shape, P1 = tp(c.T, poly[(r[1] + 1) % poly.length]), Q1 = tp(c.T, poly[r[1]]), n = sh[r[2]].shape; add(ret, two(n[r[3]], n[(r[3] + 1) % n.length], P1, Q1), sh[r[2]]); }
      else { const cP = ret.children[r[0]], cQ = ret.children[r[2]], P1 = tp(cQ.T, cQ.g.shape[r[3]]), Q1 = tp(cP.T, cP.g.shape[r[1]]), n = sh[r[4]].shape; add(ret, two(n[r[5]], n[(r[5] + 1) % n.length], P1, Q1), sh[r[4]]); }
    }
    return ret;
  }
  function metatiles(p) {
    const b1 = ev(p, 8, 2), b2 = ev(p, 21, 2), rb = tp(rotAbout(b1, -2 * Math.PI / 3), b2), p72 = ev(p, 7, 2), p252 = ev(p, 25, 2);
    const llc = isect(b1, rb, ev(p, 6, 2), p72); let w = psub(ev(p, 6, 2), llc);
    const Ho = [llc, b1]; w = tp(trot(-Math.PI / 3), w); Ho.push(padd(Ho[1], w)); Ho.push(ev(p, 14, 2)); w = tp(trot(-Math.PI / 3), w); Ho.push(psub(Ho[3], w)); Ho.push(ev(p, 6, 2));
    const nH = meta(Ho); for (const c of [0, 9, 16, 27, 26, 6, 1, 8, 10, 15]) add(nH, p.children[c].T, p.children[c].g);
    const nP = meta([p72, padd(p72, psub(b1, llc)), b1, llc]); for (const c of [7, 2, 3, 4, 28]) add(nP, p.children[c].T, p.children[c].g);
    const nF = meta([b2, ev(p, 24, 2), ev(p, 25, 0), p252, padd(p252, psub(llc, b1))]); for (const c of [21, 20, 22, 23, 24, 25]) add(nF, p.children[c].T, p.children[c].g);
    const AAA = Ho[2], BBB = padd(Ho[1], psub(Ho[4], Ho[5])), CCC = tp(rotAbout(BBB, -Math.PI / 3), AAA);
    const nT = meta([BBB, CCC, AAA]); add(nT, p.children[11].T, p.children[11].g);
    for (const m of [nH, nP, nF, nT]) recentre(m);
    return [nH, nT, nP, nF];
  }
  // every hat in a patch big enough to cover a disc of radius R (in hat units), centred on the patch
  return function (R) {
    let tiles = [Hm, Tm, Pm, Fm], top = null, level = 0;
    for (; level < 8; level++) {
      top = patch(...tiles);
      const out = []; (function walk(g, M) { if (g.hat) { out.push(M); return; } for (const c of g.children) walk(c.g, mul(M, c.T)); })(top, ident);
      let cx = 0, cy = 0; for (const M of out) { cx += M[2]; cy += M[5]; } cx /= out.length; cy /= out.length;
      let rad = 0; for (const M of out) rad = Math.max(rad, Math.hypot(M[2] - cx, M[5] - cy));
      if (rad > R * 6 || level === 7) {
        const polys = [];
        for (const M of out) { if (Math.hypot(M[2] - cx, M[5] - cy) > R + 4) continue; const p = []; for (const q of outline) { const t = tp(M, q); p.push(t.x - cx, t.y - cy); } polys.push(p); }
        return polys;
      }
      tiles = metatiles(top);
    }
  };
})();
UNIT.hat = function (R) { return HAT(R); };
/* The spectre: a chiral aperiodic monotile (Smith, Myers, Kaplan & Goodman-Strauss, 2023). Clusters of 8
   spectres (one of them a "mystic" pair) form supertiles with the same shape, recursively. Written for Tessera
   from the construction in the paper. */
const SPECTRE = (() => {
  const h = S3 / 2;
  const P = [[0, 0], [1, 0], [1.5, -h], [1.5 + h, 0.5 - h], [1.5 + h, 1.5 - h], [2.5 + h, 1.5 - h], [3 + h, 1.5], [3, 2], [3 - h, 1.5], [2.5 - h, 1.5 + h], [1.5 - h, 1.5 + h], [0.5 - h, 1.5 + h], [-h, 1.5], [0, 1]];
  const mul = (A, B) => [A[0] * B[0] + A[1] * B[3], A[0] * B[1] + A[1] * B[4], A[0] * B[2] + A[1] * B[5] + A[2], A[3] * B[0] + A[4] * B[3], A[3] * B[1] + A[4] * B[4], A[3] * B[2] + A[4] * B[5] + A[5]];
  const trot = (a) => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0], ttrans = (x, y) => [1, 0, x, 0, 1, y];
  const tp = (M, p) => [M[0] * p[0] + M[1] * p[1] + M[2], M[3] * p[0] + M[4] * p[1] + M[5]];
  const I = [1, 0, 0, 0, 1, 0];
  // a node is either a single spectre, or a group of children with transforms; every node has a 4-point "quad"
  const single = { kids: null, quad: [P[3], P[5], P[7], P[11]] };
  const mystic = { kids: [[I, single], [mul(ttrans(P[8][0], P[8][1]), trot(Math.PI / 6)), single]], quad: single.quad };
  const RULES = [[60, 3, 1], [0, 2, 0], [60, 3, 1], [60, 3, 1], [0, 2, 0], [60, 3, 1], [-120, 3, 3]];
  function supertiles(sys) {
    const quad = sys.Delta.quad, R = [-1, 0, 0, 0, 1, 0];
    let ts = [I], total = 0, rot = I, tq = quad.slice();
    for (const [ang, from, to] of RULES) {
      if (ang !== 0) { total += ang; rot = trot(total * Math.PI / 180); tq = quad.map((q) => tp(rot, q)); }
      const a = tp(ts[ts.length - 1], quad[from]), b = tq[to];
      ts.push(mul(ttrans(a[0] - b[0], a[1] - b[1]), rot));
    }
    ts = ts.map((t) => mul(R, t));
    const sq = [tp(ts[6], quad[2]), tp(ts[5], quad[1]), tp(ts[3], quad[2]), tp(ts[0], quad[1])];
    const RU = { Gamma: ["Pi", "Delta", null, "Theta", "Sigma", "Xi", "Phi", "Gamma"], Delta: ["Xi", "Delta", "Xi", "Phi", "Sigma", "Pi", "Phi", "Gamma"], Theta: ["Psi", "Delta", "Pi", "Phi", "Sigma", "Pi", "Phi", "Gamma"], Lambda: ["Psi", "Delta", "Xi", "Phi", "Sigma", "Pi", "Phi", "Gamma"], Xi: ["Psi", "Delta", "Pi", "Phi", "Sigma", "Psi", "Phi", "Gamma"], Pi: ["Psi", "Delta", "Xi", "Phi", "Sigma", "Psi", "Phi", "Gamma"], Sigma: ["Xi", "Delta", "Xi", "Phi", "Sigma", "Pi", "Lambda", "Gamma"], Phi: ["Psi", "Delta", "Psi", "Phi", "Sigma", "Pi", "Phi", "Gamma"], Psi: ["Psi", "Delta", "Psi", "Phi", "Sigma", "Psi", "Phi", "Gamma"] };
    const out = {};
    for (const [lab, subs] of Object.entries(RU)) { const kids = []; subs.forEach((s, i) => { if (s) kids.push([ts[i], sys[s]]); }); out[lab] = { kids, quad: sq }; }
    return out;
  }
  const BASE = {}; for (const l of ["Delta", "Theta", "Lambda", "Xi", "Pi", "Sigma", "Phi", "Psi"]) BASE[l] = single; BASE.Gamma = mystic;
  return function (R) {
    let sys = BASE;
    for (let level = 0; level < 7; level++) {
      sys = supertiles(sys);
      const ms = []; (function walk(n, M) { if (!n.kids) { ms.push(M); return; } for (const [T, c] of n.kids) walk(c, mul(M, T)); })(sys.Delta, I);
      let cx = 0, cy = 0; for (const M of ms) { cx += M[2]; cy += M[5]; } cx /= ms.length; cy /= ms.length;
      let rad = 0; for (const M of ms) rad = Math.max(rad, Math.hypot(M[2] - cx, M[5] - cy));
      if (rad > R * 6 || level === 6) {
        const polys = [];
        for (const M of ms) { if (Math.hypot(M[2] - cx, M[5] - cy) > R + 5) continue; const p = []; for (const q of P) { const t = tp(M, q); p.push(t[0] - cx, t[1] - cy); } polys.push(p); }
        return polys;
      }
    }
  };
})();
UNIT.spectre = function (R) { return SPECTRE(R); };
/* ---- Sacred geometry: motifs drawn as lines and circles across the plane. Every region the lines enclose
   becomes a tile, so the tiles always fill the canvas exactly. ---- */
const ARR = (() => {
  // faces of a set of polylines. Each polyline is [[x,y], ...]; closed ones repeat the first point.
  function faces(lines, R, margin = 3) {
    const segs = [], M2 = (R + margin) ** 2, far = (p) => p[0] * p[0] + p[1] * p[1] > M2;
    for (const L of lines) for (let i = 0; i + 1 < L.length; i++) { const a = L[i], b = L[i + 1]; if (far(a) && far(b)) continue; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-9) segs.push([a[0], a[1], b[0], b[1]]); }
    // spatial hash for crossing tests
    const cs = 0.6, cells = new Map(), ck = (i, j) => i * 100003 + j;
    segs.forEach((s, k) => {
      const i0 = Math.floor(Math.min(s[0], s[2]) / cs), i1 = Math.floor(Math.max(s[0], s[2]) / cs), j0 = Math.floor(Math.min(s[1], s[3]) / cs), j1 = Math.floor(Math.max(s[1], s[3]) / cs);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const key = ck(i, j); let c = cells.get(key); if (!c) cells.set(key, c = []); c.push(k); }
    });
    const cuts = segs.map(() => [0, 1]);
    for (const c of cells.values()) for (let x = 0; x < c.length; x++) for (let y = x + 1; y < c.length; y++) {
      const a = c[x], b = c[y]; if (a === b) continue;
      const p = segs[a], q = segs[b], rx = p[2] - p[0], ry = p[3] - p[1], sx = q[2] - q[0], sy = q[3] - q[1], d = rx * sy - ry * sx;
      if (Math.abs(d) < 1e-12) continue;
      const qx = q[0] - p[0], qy = q[1] - p[1], t = (qx * sy - qy * sx) / d, u = (qx * ry - qy * rx) / d;
      if (t > 1e-9 && t < 1 - 1e-9 && u >= -1e-9 && u <= 1 + 1e-9) cuts[a].push(t);
      if (u > 1e-9 && u < 1 - 1e-9 && t >= -1e-9 && t <= 1 + 1e-9) cuts[b].push(u);
    }
    // vertices (snapped) and undirected edges
    const vid = new Map(), V = [], q = 1e5;
    const vert = (x, y) => { const key = Math.round(x * q) * 1e8 + Math.round(y * q); let id = vid.get(key); if (id === undefined) { id = V.length; vid.set(key, id); V.push([x, y]); } return id; };
    const E = new Set(), adj = [];
    segs.forEach((s, k) => {
      const ts = cuts[k].sort((m, n) => m - n); let prev = vert(s[0], s[1]);
      for (let i = 1; i < ts.length; i++) {
        const t = ts[i], cur = vert(s[0] + (s[2] - s[0]) * t, s[1] + (s[3] - s[1]) * t);
        if (cur !== prev) { const key = prev < cur ? prev * 1e7 + cur : cur * 1e7 + prev; if (!E.has(key)) { E.add(key); (adj[prev] = adj[prev] || []).push(cur); (adj[cur] = adj[cur] || []).push(prev); } }
        prev = cur;
      }
    });
    // drop dangling ends
    const deg = V.map((_, i) => (adj[i] || []).length), dead = new Set(), stack = [];
    deg.forEach((d, i) => { if (d === 1) stack.push(i); });
    while (stack.length) { const v = stack.pop(); if (dead.has(v)) continue; dead.add(v); for (const w of adj[v] || []) if (!dead.has(w) && --deg[w] === 1) stack.push(w); }
    const out = V.map((p, i) => dead.has(i) ? [] : (adj[i] || []).filter((w) => !dead.has(w)).map((w) => [Math.atan2(V[w][1] - p[1], V[w][0] - p[0]), w]).sort((m, n) => m[0] - n[0]).map((e) => e[1]));
    // trace faces: from half-edge u->v, the next edge is the one just clockwise of v->u around v
    const used = new Set(), res = [];
    for (let u = 0; u < V.length; u++) for (const v of out[u]) {
      const k0 = u * 1e7 + v; if (used.has(k0)) continue;
      const poly = []; let a = u, b = v, guard = 0, area = 0;
      while (guard++ < 100000) {
        const key = a * 1e7 + b; if (used.has(key)) break; used.add(key);
        poly.push(V[a][0], V[a][1]); area += V[a][0] * V[b][1] - V[b][0] * V[a][1];
        const nb = out[b], i = nb.indexOf(a), c = nb[(i - 1 + nb.length) % nb.length]; a = b; b = c;
      }
      if (area <= 1e-9) continue; // the outside, or a sliver
      let sx = 0, sy = 0; for (let i = 0; i < poly.length; i += 2) { sx += poly[i]; sy += poly[i + 1]; }
      if (Math.hypot(sx * 2 / poly.length, sy * 2 / poly.length) <= R) res.push(poly);
    }
    return res;
  }
  const circle = (x, y, r, n = 36, a0 = 0.1) => { const o = []; for (let k = 0; k <= n; k++) { const a = a0 + 2 * Math.PI * k / n; o.push([x + r * Math.cos(a), y + r * Math.sin(a)]); } return o; };
  const star = (x, y, r, n, step, a0) => { // {n/step} star polygon, drawn as its separate closed loops
    const o = [], loops = gcd(n, step);
    for (let s = 0; s < loops; s++) { const L = []; for (let k = 0; k <= n / loops; k++) { const a = a0 + 2 * Math.PI * (s + k * step) / n; L.push([x + r * Math.cos(a), y + r * Math.sin(a)]); } o.push(L); }
    return o;
  };
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  const each = (a, b, R, fn) => lattice(a, b, R + 3, fn);
  return {
    faces, circle, star,
    // Seed of Life: seven circles, the seeds set so their outer circles overlap their neighbours'
    seed(R) { const L = []; each([3.7, 0], [1.85, 1.85 * S3], R, (x, y) => { L.push(circle(x, y, 1), circle(x, y, 2, 60)); for (let k = 0; k < 6; k++) L.push(circle(x + Math.cos(k * Math.PI / 3), y + Math.sin(k * Math.PI / 3), 1)); }); return faces(L, R); },
    // Metatron's Cube: the 13 centres of the Fruit of Life, every pair joined by a line
    metatron(R) {
      const L = [], P = [[0, 0]];
      for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; P.push([2 * Math.cos(a), 2 * Math.sin(a)], [4 * Math.cos(a), 4 * Math.sin(a)]); }
      each([4 * S3, 0], [2 * S3, 6], R, (x, y) => { for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) L.push([[x + P[i][0], y + P[i][1]], [x + P[j][0], y + P[j][1]]]); });
      return faces(L, R, 9);
    },
    // hexagrams: two triangles each, their points meeting
    hexagram(R) { const L = []; each([2, 0], [1, S3], R, (x, y) => L.push(...star(x, y, 2 / S3, 6, 2, Math.PI / 6))); return faces(L, R); },
    // unicursal hexagram, one unbroken line, each in its own hexagon
    unicursal(R) {
      const L = [], r = 1, h = (a) => [Math.cos(a), Math.sin(a)];
      const V = [0, 1, 2, 3, 4, 5].map((k) => h(Math.PI / 2 + k * Math.PI / 3)); // top, upper-left, lower-left, bottom, lower-right, upper-right
      const path = [0, 2, 5, 3, 1, 4, 0].map((i) => V[i]); // 0->lower-left->upper-right->bottom->upper-left->lower-right->top
      each([S3, 0], [S3 / 2, 1.5], R, (x, y) => { L.push(path.map((p) => [x + p[0] * r, y + p[1] * r])); L.push(V.concat([V[0]]).map((p) => [x + p[0], y + p[1]])); });
      return faces(L, R);
    },
    // octagrams: eight-pointed stars, two squares each, on a square grid
    octagram(R) { const L = []; each([1, 0], [0, 1], R, (x, y) => { L.push(...star(x, y, 0.5, 8, 2, 0)); }); return faces(L, R); },
    // squared circle: a circle in each square, quartered by the diagonals
    squared(R) { const L = [], r = 0.5; each([1, 0], [0, 1], R, (x, y) => { L.push(circle(x, y, r, 40, 0), [[x - 0.5, y - 0.5], [x + 0.5, y - 0.5], [x + 0.5, y + 0.5]], [[x - 0.5, y - 0.5], [x + 0.5, y + 0.5]], [[x + 0.5, y - 0.5], [x - 0.5, y + 0.5]]); }); return faces(L, R); }
  };
})();
UNIT.seed = (R) => ARR.seed(R);
UNIT.metatron = (R) => ARR.metatron(R);
UNIT.hexagram = (R) => ARR.hexagram(R);
UNIT.unicursal = (R) => ARR.unicursal(R);
UNIT.octagram = (R) => ARR.octagram(R);
UNIT.squared = (R) => ARR.squared(R);
/* prismatic pentagons: the dual of Rows, every tile a house shape */
UNIT.prism = function (R) { return dualOf(UNIT.rows(R + 4)); };
UNIT.triquetra = function (R) {
  // three circles of a Venn, each with its outer arc left off: three leaves, interlaced, inside a circle
  const s = 1 / S3, h = S3 / 2, tip = s / 2 + h, motif = [];
  const P = [0, 1, 2].map((k) => { const a = Math.PI / 2 + k * 2 * Math.PI / 3; return [s * Math.cos(a), s * Math.sin(a)]; });
  for (let i = 0; i < 3; i++) {
    const tips = [1, 2].map((d) => { const j = (i + d) % 3, k = (i + 3 - d) % 3, a = Math.atan2(-P[k][1], -P[k][0]); return Math.atan2(tip * Math.sin(a) - P[i][1], tip * Math.cos(a) - P[i][0]); });
    const inward = Math.atan2(-P[i][1], -P[i][0]);
    let a1 = tips[0], d = tips[1] - a1; d = ((d % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const mid = a1 + d / 2, hits = Math.cos(mid - inward) > 0;
    if (!hits) d -= 2 * Math.PI;
    const arc = []; for (let k = 0; k <= 40; k++) { const a = a1 + d * k / 40; arc.push([P[i][0] + Math.cos(a), P[i][1] + Math.sin(a)]); }
    motif.push(arc);
  }
  const L = [];
  lattice([2.2, 0], [1.1, 1.1 * S3], R + 3, (x, y) => {
    for (const m of motif) L.push(m.map((p) => [x + p[0], y + p[1]]));
    L.push(ARR.circle(x, y, 2 / S3, 48, Math.PI / 6));
  });
  return ARR.faces(L, R);
};
/* Penrose: Robinson-triangle subdivision, merged into kites+darts (P2) or thick+thin rhombs (P3) */
function penrose(kind, n, H) {
  const Rs = 0.5 * Math.hypot(W, H) * 1.06;
  const k = Math.max(1, Math.min(9, Math.round(Math.log(Rs * n / W * (kind === "p2" ? 0.95 : 0.9)) / Math.log(PHI))));
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  let t = [];
  for (let i = 0; i < 10; i++) {
    let B = [Rs * Math.cos((2 * i - 1) * Math.PI / 10), Rs * Math.sin((2 * i - 1) * Math.PI / 10)];
    let C = [Rs * Math.cos((2 * i + 1) * Math.PI / 10), Rs * Math.sin((2 * i + 1) * Math.PI / 10)];
    if (i % 2 === 0) [B, C] = [C, B];
    t.push(kind === "p2" ? [0, B, [0, 0], C] : [0, [0, 0], B, C]);
  }
  for (let s = 0; s < k; s++) {
    const r = [];
    for (const [c, A, B, C] of t) {
      if (kind === "p2") {
        if (c === 0) { const Q = lerp(A, B, 1 / PHI), R = lerp(B, C, 1 / PHI); r.push([1, R, Q, B], [0, Q, A, R], [0, C, A, R]); }
        else { const P = lerp(C, A, 1 / PHI); r.push([1, B, P, A], [0, P, C, B]); }
      } else {
        if (c === 0) { const P = lerp(A, B, 1 / PHI); r.push([0, C, P, B], [1, P, C, A]); }
        else { const Q = lerp(B, A, 1 / PHI), R = lerp(B, C, 1 / PHI); r.push([1, R, C, A], [1, Q, R, B], [0, R, Q, A]); }
      }
    }
    t = r;
  }
  const key = (p) => Math.round(p[0] * 100) + "," + Math.round(p[1] * 100), m = new Map();
  for (const x of t) { const a = key(x[2]), b = key(x[3]); const kk = x[0] + "|" + (a < b ? a + "|" + b : b + "|" + a); const g = m.get(kk); if (g) g.push(x); else m.set(kk, [x]); }
  const out = [];
  for (const g of m.values()) { if (g.length !== 2) continue; const [a, b] = g; out.push([a[2][0], a[2][1], a[1][0], a[1][1], a[3][0], a[3][1], b[1][0], b[1][1]]); }
  return out;
}
function unitGen(name, span) {
  return (n, H) => {
    const k = W / (n * span), R = 0.5 * Math.hypot(W, H) / k + 2;
    return UNIT[name](R).map((p) => p.map((v) => v * k));
  };
}
const GRIDS = {
  square:     { name: "Squares",    note: "4.4.4.4",                 group: "Classic",       min: 4, max: 96, def: 24, spin: 4, thumbN: 5, gen: unitGen("square", 1) },
  tri:        { name: "Triangles",  note: "3.3.3.3.3.3",             group: "Classic",       min: 4, max: 80, def: 24, spin: 6, thumbN: 5, gen: unitGen("tri", 1) },
  hex:        { name: "Hexagons",   note: "6.6.6",                   group: "Classic",       min: 4, max: 64, def: 20, spin: 6, thumbN: 4, gen: unitGen("hex", S3) },
  rhombille:  { name: "Diamonds",   note: "3 make a cube",           group: "Classic",       min: 3, max: 48, def: 14, spin: 3, thumbN: 3, gen: unitGen("rhombille", S3) },
  kagome:     { name: "Kagome",     note: "3.6.3.6",                 group: "Mixed shapes",  min: 3, max: 48, def: 12, spin: 6, thumbN: 3, gen: unitGen("kagome", 2) },
  octagons:   { name: "Octagons",   note: "4.8.8",                   group: "Mixed shapes",  min: 3, max: 48, def: 12, spin: 4, thumbN: 3, gen: unitGen("octagons", 1 + Math.SQRT2) },
  snubsquare: { name: "Snub square", note: "3.3.4.3.4",              group: "Mixed shapes",  min: 3, max: 48, def: 12, spin: 4, thumbN: 4, gen: unitGen("snubsquare", (1 + S3) / 2) },
  mosaic:     { name: "Mosaic",     note: "3.4.6.4",                 group: "Mixed shapes",  min: 3, max: 36, def: 9,  spin: 6, thumbN: 2.4, gen: unitGen("mosaic", 1 + S3) },
  dodecagons: { name: "Dodecagons", note: "3.12.12",                 group: "Mixed shapes",  min: 2, max: 30, def: 7,  spin: 6, thumbN: 2, gen: unitGen("dodecagons", 2 + S3) },
  rows:       { name: "Rows",       note: "3.3.3.4.4",               group: "Mixed shapes",  min: 4, max: 64, def: 16, spin: 2, thumbN: 4, gen: unitGen("rows", 1) },
  snubhex:    { name: "Snub hexagonal", note: "3.3.3.3.6",           group: "Mixed shapes",  min: 2, max: 30, def: 8,  spin: 6, thumbN: 2.2, gen: unitGen("snubhex", Math.sqrt(7)) },
  trunctri:   { name: "Big dodecagons", note: "4.6.12",              group: "Mixed shapes",  min: 2, max: 24, def: 6,  spin: 6, thumbN: 1.6, gen: unitGen("trunctri", 3 + S3) },
  cairo:      { name: "Pentagons",  note: "Cairo tiling",            group: "Pentagons & kites", min: 3, max: 48, def: 14, spin: 4, thumbN: 3, gen: unitGen("cairo", 0.625) },
  florets:    { name: "Florets",    note: "6-petal flowers",         group: "Pentagons & kites", min: 2, max: 24, def: 7,  spin: 6, thumbN: 2, gen: unitGen("florets", Math.sqrt(7)) },
  kites:      { name: "Kites",      note: "What the hat is made of", group: "Pentagons & kites", min: 3, max: 40, def: 10, spin: 6, thumbN: 3, gen: unitGen("kites", S3) },
  prism:      { name: "Prisms",     note: "House-shaped pentagons",  group: "Pentagons & kites", min: 3, max: 48, def: 12, spin: 2, thumbN: 3, gen: unitGen("prism", 1.2) },
  bricks:     { name: "Bricks",     note: "Running bond",            group: "Patterns",      min: 3, max: 64, def: 14, spin: 2, thumbN: 3, gen: unitGen("bricks", 2) },
  basket:     { name: "Basketweave", note: "Pairs, turned",          group: "Patterns",      min: 3, max: 48, def: 10, spin: 4, thumbN: 2.5, gen: unitGen("basket", 2) },
  herring:    { name: "Herringbone", note: "Zigzag pairs",           group: "Patterns",      min: 3, max: 48, def: 10, spin: 2, thumbN: 2.5, gen: unitGen("herring", 2) },
  arrows:     { name: "Arrows",     note: "Chevrons",                group: "Patterns",      min: 3, max: 48, def: 10, spin: 2, thumbN: 2.5, gen: unitGen("arrows", 2) },
  penrose:    { name: "Stars",      note: "Penrose kites + darts",   group: "Never repeats", min: 4, max: 44, def: 16, spin: 5, thumbN: 5, gen: (n, H) => penrose("p2", n, H) },
  rhombs:     { name: "Rhombs",     note: "Penrose rhombs",          group: "Never repeats", min: 4, max: 44, def: 14, spin: 5, thumbN: 5, gen: (n, H) => penrose("p3", n, H) },
  hat:        { name: "The Hat",    note: "One tile, never repeats",  group: "Never repeats", min: 3, max: 36, def: 10, spin: 6, thumbN: 3, gen: unitGen("hat", 1.9) },
  spectre:    { name: "Spectre",    note: "One tile, no mirror",      group: "Never repeats", min: 2, max: 24, def: 7,  spin: 6, thumbN: 2, gen: unitGen("spectre", 2.9) },
  flower:     { name: "Flower of Life", note: "Overlapping circles",   group: "Sacred geometry", min: 3, max: 36, def: 8,  spin: 6, thumbN: 2.2, gen: unitGen("flower", 1) },
  seed:       { name: "Seed of Life", note: "Seven circles",          group: "Sacred geometry", min: 1, max: 7,  def: 3,  spin: 6, thumbN: 1.1, gen: unitGen("seed", 3.7) },
  metatron:   { name: "Metatron's Cube", note: "13 centres, all joined", group: "Sacred geometry", min: 1, max: 5, def: 2, spin: 6, thumbN: 0.6, gen: unitGen("metatron", 4 * S3) },
  hexagram:   { name: "Hexagrams",  note: "Six-pointed stars",       group: "Sacred geometry", min: 2, max: 24, def: 6,  spin: 6, thumbN: 1.6, gen: unitGen("hexagram", 2) },
  unicursal:  { name: "Unicursal stars", note: "One unbroken line",  group: "Sacred geometry", min: 2, max: 20, def: 4,  spin: 2, thumbN: 1.4, gen: unitGen("unicursal", S3) },
  triquetra:  { name: "Triquetra",  note: "Three leaves, one circle", group: "Sacred geometry", min: 1, max: 12, def: 4, spin: 3, thumbN: 1.3, gen: unitGen("triquetra", 2.2) },
  octagram:   { name: "Eight-point stars", note: "Two squares each", group: "Sacred geometry", min: 2, max: 24, def: 6,  spin: 4, thumbN: 1.6, gen: unitGen("octagram", 1) },
  squared:    { name: "Squared circles", note: "Circle in the square", group: "Sacred geometry", min: 2, max: 18, def: 6, spin: 4, thumbN: 1.6, gen: unitGen("squared", 1) }
};
const ASPECTS = { "1:1": [1, "Square"], "4:5": [1.25, "Portrait"], "9:16": [16 / 9, "Phone"], "16:9": [9 / 16, "Wide"] };

/* ================= grid build ================= */
const gridCache = new Map();
/* Rotate: turn the grid (and the art on it) in steps: 15° (18° for the five-fold Penrose grids), as far as you like.
   A grid looks the same after a turn that matches its own symmetry (60° for triangles, 90° for squares), so the
   recipe stores the turn reduced by that amount: the same picture always has the same recipe. Stored as r (degrees);
   a recipe without r is unturned. */
const rotStep = (type) => GRIDS[type] && GRIDS[type].spin === 5 ? 18 : 15;
const periodCache = {};
// the smallest turn that maps the grid onto itself around the centre (360 when none does, as for the hat)
function rotPeriod(type) {
  if (periodCache[type]) return periodCache[type];
  const g = GRIDS[type], n = Math.max(g.min, Math.min(g.max, Math.round(g.def * 0.8)));
  let period = 360;
  try {
    const gr = buildGrid(type, n, "1:1", 0), R = 0.3 * gr.W, inner = gr.cells.filter((c) => Math.hypot(c.cx, c.cy) < R), tol = gr.cellSize * 0.08;
    const has = (x, y) => gr.cells.some((c) => Math.abs(c.cx - x) < tol && Math.abs(c.cy - y) < tol);
    for (const k of [12, 10, 8, 6, 5, 4, 3, 2]) {
      if (360 / k >= period || 360 % k) continue;
      const a = 2 * Math.PI / k, cs = Math.cos(a), sn = Math.sin(a);
      if (inner.length && inner.every((c) => has(c.cx * cs - c.cy * sn, c.cx * sn + c.cy * cs))) period = 360 / k;
    }
  } catch (e) {}
  return (periodCache[type] = period);
}
const rotCanon = (type, deg) => { const p = rotPeriod(type); return Math.round((((deg % p) + p) % p) * 1e6) / 1e6; };
function getGrid(type, n, aspect, withSyms, rot) {
  rot = +rot || 0;
  const k = type + "|" + n + "|" + aspect + "|" + rot;
  let g = gridCache.get(k);
  if (!g) { g = buildGrid(type, n, aspect, rot); gridCache.set(k, g); if (gridCache.size > 8) gridCache.delete(gridCache.keys().next().value); }
  if (withSyms && !g.syms) g.syms = testSymmetries(g);
  return g;
}
function buildGrid(type, n, aspect, rot) {
  const H = W * ASPECTS[aspect][0];
  const raw = GRIDS[type].gen(n, H);
  // the tilings are generated over a disc around the centre, so turning them still covers the whole canvas
  if (rot) { const a = rot * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a); for (const arr of raw) for (let i = 0; i < arr.length; i += 2) { const x = arr[i], y = arr[i + 1]; arr[i] = x * cs - y * sn; arr[i + 1] = x * sn + y * cs; } }
  const hx = W / 2, hy = H / 2, cells = [];
  for (const arr of raw) {
    let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity, sx = 0, sy = 0;
    for (let i = 0; i < arr.length; i += 2) {
      arr[i] = Math.round(arr[i] * 1e4) / 1e4; arr[i + 1] = Math.round(arr[i + 1] * 1e4) / 1e4;
      const x = arr[i], y = arr[i + 1];
      if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y; sx += x; sy += y;
    }
    if (maxx <= -hx + 1e-3 || minx >= hx - 1e-3 || maxy <= -hy + 1e-3 || miny >= hy - 1e-3) continue;
    const np = arr.length / 2;
    cells.push({ p: Float32Array.from(arr), cx: sx / np, cy: sy / np, minx, miny, maxx, maxy });
  }
  // deterministic order: row-major by centroid, so recipes mean the same thing on every device
  cells.sort((a, b) => (Math.round(a.cy * 10) - Math.round(b.cy * 10)) || (a.cx - b.cx));
  let area = 0; const sample = Math.min(cells.length, 400);
  for (let i = 0; i < sample; i++) area += polyArea(cells[(i * 7919) % cells.length].p);
  const cellSize = Math.sqrt(area / sample);
  const g = { type, n, aspect, rot: rot || 0, W, H, cells, cellSize };
  const bs = cellSize * 2, cols = Math.ceil(W / bs) + 2, rows = Math.ceil(H / bs) + 2;
  const buckets = Array.from({ length: cols * rows }, () => []), cbuck = Array.from({ length: cols * rows }, () => []);
  const bx = (x) => Math.max(0, Math.min(cols - 1, Math.floor((x + hx) / bs) + 1));
  const by = (y) => Math.max(0, Math.min(rows - 1, Math.floor((y + hy) / bs) + 1));
  cells.forEach((c, i) => {
    for (let y = by(c.miny); y <= by(c.maxy); y++) for (let x = bx(c.minx); x <= bx(c.maxx); x++) buckets[y * cols + x].push(i);
    cbuck[by(c.cy) * cols + bx(c.cx)].push(i);
  });
  Object.assign(g, { bs, cols, rows, buckets, cbuck, bx, by });
  const em = new Map(), K = (x, y) => Math.round(x * 20) + ":" + Math.round(y * 20);
  cells.forEach((c, i) => {
    const p = c.p, m = p.length;
    for (let k = 0; k < m; k += 2) {
      const a = K(p[k], p[k + 1]), b = K(p[(k + 2) % m], p[(k + 3) % m]), kk = a < b ? a + "|" + b : b + "|" + a;
      const l = em.get(kk); if (l) l.push(i); else em.set(kk, [i]);
    }
  });
  const adj = cells.map(() => []), edges = [];
  for (const l of em.values()) if (l.length === 2) { adj[l[0]].push(l[1]); adj[l[1]].push(l[0]); edges.push(l[0] < l[1] ? [l[0], l[1]] : [l[1], l[0]]); }
  g.adj = adj; g.edges = edges;
  return g;
}
function polyArea(p) { let a = 0; for (let i = 0, m = p.length; i < m; i += 2) { const j = (i + 2) % m; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } return Math.abs(a / 2); }
function pip(p, x, y) { let ins = false; for (let i = 0, m = p.length, j = m - 2; i < m; j = i, i += 2) { const xi = p[i], yi = p[i + 1], xj = p[j], yj = p[j + 1]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ins = !ins; } return ins; }
function cellAt(g, x, y) {
  if (Math.abs(x) > g.W / 2 || Math.abs(y) > g.H / 2) return -1;
  for (const i of g.buckets[g.by(y) * g.cols + g.bx(x)]) if (pip(g.cells[i].p, x, y)) return i;
  return -1;
}
function nearestCentroid(g, x, y, tol) {
  // a tile on the edge can have its middle just outside the canvas, so look a tile's width beyond it
  if (Math.abs(x) > g.W / 2 + tol + g.cellSize || Math.abs(y) > g.H / 2 + tol + g.cellSize) return -1;
  const cx = g.bx(x), cy = g.by(y); let best = -1, bd = tol * tol;
  for (let yy = cy - 1; yy <= cy + 1; yy++) for (let xx = cx - 1; xx <= cx + 1; xx++) {
    if (xx < 0 || yy < 0 || xx >= g.cols || yy >= g.rows) continue;
    for (const i of g.cbuck[yy * g.cols + xx]) { const c = g.cells[i], d = (c.cx - x) ** 2 + (c.cy - y) ** 2; if (d < bd) { bd = d; best = i; } }
  }
  return best;
}
function rot(a) { const c = Math.cos(a), s = Math.sin(a); return [c, -s, s, c]; }
function mul(A, B) { return [A[0] * B[0] + A[1] * B[2], A[0] * B[1] + A[1] * B[3], A[2] * B[0] + A[3] * B[2], A[2] * B[1] + A[3] * B[3]]; }
function testSymmetries(g) {
  const n = GRIDS[g.type].spin, I = [1, 0, 0, 1], MX = [-1, 0, 0, 1], MY = [1, 0, 0, -1];
  const spins = []; for (let k = 0; k < n; k++) spins.push(rot(2 * Math.PI * k / n));
  const groups = { mirror: { label: "Mirror", kind: "mirror", d: 1, mats: [I, MX] } };
  for (let d = 2; d <= 6; d++) {
    const sp = []; for (let k = 0; k < d; k++) sp.push(rot(2 * Math.PI * k / d));
    groups["spin" + d] = { label: "Spin ×" + d, kind: "spin", d, mats: sp };
    groups["kaleido" + d] = { label: "Kaleido ×" + d, kind: "kaleido", d, mats: sp.concat(sp.map((r) => mul(r, MX))) };
  }
  const R = Math.min(g.W, g.H) * 0.4, tol = g.cellSize * 0.18;
  delete groups.spin1; delete groups.kaleido1;
  const pool = []; g.cells.forEach((c, i) => { if (Math.hypot(c.cx, c.cy) < R) pool.push(i); });
  const step = Math.max(1, Math.floor(pool.length / 300)), pick = pool.filter((_, k) => k % step === 0);
  const ok = {};
  for (const [id, gr] of Object.entries(groups)) {
    let good = 0, tot = 0;
    for (const i of pick) for (const M of gr.mats.slice(1)) { const c = g.cells[i]; tot++; if (nearestCentroid(g, M[0] * c.cx + M[1] * c.cy, M[2] * c.cx + M[3] * c.cy, tol) >= 0) good++; }
    if (tot && good / tot > 0.97) ok[id] = gr;
  }
  return ok;
}


function trace(c, p) { c.moveTo(p[0], p[1]); for (let k = 2; k < p.length; k += 2) c.lineTo(p[k], p[k + 1]); c.closePath(); }
function allIdx(g) { const a = new Array(g.cells.length); for (let i = 0; i < a.length; i++) a[i] = i; return a; }
const FINISHES = { "": "Flat", shadow: "Shadow", jewel: "Jewel", metal: "Metallic" };
const FIN_CODE = { shadow: "s", jewel: "j", metal: "m" }, FIN_OF = { s: "shadow", j: "jewel", m: "metal" }, FIN_NUM = { "": 0, shadow: 1, jewel: 2, metal: 3 }, FIN_BY_NUM = ["", "shadow", "jewel", "metal"], baseOf = (k) => k && k.length > 7 ? k.slice(0, 7) : k, finOf = (k) => k && k.length > 7 ? FIN_OF[k[7]] || "" : "", withFin = (c, f) => c ? c.slice(0, 7) + (FIN_CODE[f] || "") : c;
function drawFinish(c, g, col, ids) {
  const cells = g.cells, cs = g.cellSize, lx = -0.6, ly = -0.8;
  for (const i of ids) {
    const fin = finOf(col[i]); if (!fin) continue;
    const p = cells[i].p, n = p.length / 2, cx = cells[i].cx, cy = cells[i].cy;
    let R = 0; for (let k = 0; k < p.length; k += 2) R = Math.max(R, Math.hypot(p[k] - cx, p[k + 1] - cy));
    c.save(); c.beginPath(); trace(c, p); c.clip();
    if (fin === "jewel") {
      const gr = c.createRadialGradient(cx + lx * R * 0.35, cy + ly * R * 0.35, R * 0.05, cx, cy, R * 1.05);
      gr.addColorStop(0, "rgba(255,255,255,0.5)"); gr.addColorStop(0.35, "rgba(255,255,255,0.1)"); gr.addColorStop(0.75, "rgba(0,0,0,0.12)"); gr.addColorStop(1, "rgba(0,0,0,0.42)");
      c.fillStyle = gr; c.fillRect(cx - R, cy - R, R * 2, R * 2);
    } else if (fin === "metal") {
      const gr = c.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
      gr.addColorStop(0, "rgba(255,255,255,0.42)"); gr.addColorStop(0.3, "rgba(0,0,0,0.18)"); gr.addColorStop(0.5, "rgba(255,255,255,0.5)"); gr.addColorStop(0.62, "rgba(255,255,255,0.08)"); gr.addColorStop(1, "rgba(0,0,0,0.32)");
      c.fillStyle = gr; c.fillRect(cx - R, cy - R, R * 2, R * 2);
    }
    // the edges: a bevel band along each edge, lit or shaded by which way it faces. The bands meet in mitred seams at
    // the corners, so no corner is painted twice (overlapping strokes made corners glow brighter than the edges)
    const wantW = cs * (fin === "shadow" ? 0.12 : fin === "jewel" ? 0.08 : 0.06), str = fin === "shadow" ? 0.5 : 0.42;
    const nrm = []; let inr = Infinity;
    for (let k = 0; k < n; k++) {
      const ax = p[2 * k], ay = p[2 * k + 1], bx = p[(2 * k + 2) % p.length], by = p[(2 * k + 3) % p.length];
      let nx = by - ay, ny = -(bx - ax); const m = Math.hypot(nx, ny) || 1; nx /= m; ny /= m;
      if (nx * ((ax + bx) / 2 - cx) + ny * ((ay + by) / 2 - cy) < 0) { nx = -nx; ny = -ny; } // outward
      nrm.push([nx, ny]); inr = Math.min(inr, Math.abs(nx * (ax - cx) + ny * (ay - cy)));
    }
    const d = Math.min(wantW, inr * 0.6), q = [];
    for (let k = 0; k < n; k++) { // each corner moved inward along both of its edges' normals by d
      const [n1x, n1y] = nrm[(k + n - 1) % n], [n2x, n2y] = nrm[k], dot = n1x * n2x + n1y * n2y, f = d / Math.max(0.25, 1 + dot);
      q.push([p[2 * k] - (n1x + n2x) * f, p[2 * k + 1] - (n1y + n2y) * f]);
    }
    for (let k = 0; k < n; k++) {
      const k2 = (k + 1) % n, lit = nrm[k][0] * lx + nrm[k][1] * ly;
      c.fillStyle = lit > 0 ? `rgba(255,255,255,${(str * lit).toFixed(3)})` : `rgba(0,0,0,${(str * -lit).toFixed(3)})`;
      c.beginPath(); c.moveTo(p[2 * k], p[2 * k + 1]); c.lineTo(p[2 * k2], p[2 * k2 + 1]); c.lineTo(q[k2][0], q[k2][1]); c.lineTo(q[k][0], q[k][1]); c.closePath(); c.fill();
    }
    if (fin === "jewel") { // the glint: a soft glow and a fine bright streak, small and off toward the light
      const gx = cx + lx * R * 0.4, gy = cy + ly * R * 0.4, gw = c.createRadialGradient(gx, gy, 0, gx, gy, R * 0.22);
      gw.addColorStop(0, "rgba(255,255,255,0.45)"); gw.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = gw; c.fillRect(gx - R * 0.22, gy - R * 0.22, R * 0.44, R * 0.44);
      c.fillStyle = "rgba(255,255,255,0.8)"; c.beginPath(); c.ellipse(gx, gy, R * 0.075, R * 0.022, Math.atan2(ly, lx) + Math.PI / 2, 0, 6.283); c.fill();
    }
    c.restore();
  }
}
function drawArt(c, s, ox, oy, o) {
  const g = o.grid || G, col = o.colors || colors, paper = o.paper || S.paper, cells = g.cells;
  c.save(); c.setTransform(s, 0, 0, s, ox, oy);
  c.beginPath(); c.rect(-g.W / 2, -g.H / 2, g.W, g.H); c.clip();
  if (!o.transparent) { c.fillStyle = paper; c.fillRect(-g.W / 2, -g.H / 2, g.W, g.H); }
  const list = o.list || allIdx(g), groups = new Map();
  for (const i of list) { const k = col[i]; if (!k) continue; const l = groups.get(k); if (l) l.push(i); else groups.set(k, [i]); }
  c.lineJoin = "round";
  let fins = false;
  for (const [k, ids] of groups) { const b = baseOf(k); if (b !== k) fins = true; c.beginPath(); for (const i of ids) trace(c, cells[i].p); c.fillStyle = b; c.fill(); c.strokeStyle = b; c.lineWidth = o.seam; c.stroke(); }
  if (fins) drawFinish(c, g, col, list);
  if (o.lines && o.outline) drawOutline(c, g, col, list, o.lineColor, o.lineW * 1.7);
  else if (o.lines) { c.beginPath(); for (const i of list) trace(c, cells[i].p); c.strokeStyle = o.lineColor; c.lineWidth = o.lineW; c.stroke(); }
  c.restore();
}
const unrle = (s, t) => { const out = new Array(t); let i = 0; for (const tok of s.split(".")) { const [a, b] = tok.split("*"); const k = parseInt(a, 36), run = b ? parseInt(b, 36) : 1; for (let q = 0; q < run; q++) out[i++] = k; } return out; };
function decodeRecipe(r) {
  const g = getGrid(r.g, r.n, r.a, false, r.r || 0);
  if (g.cells.length !== r.t) throw new Error("tile count mismatch");
  const col = unrle(r.c, r.t).map((k) => k ? r.pal[k - 1] : null), frameList = [col];
  for (const fs of r.f || []) { const prev = frameList[frameList.length - 1]; frameList.push(unrle(fs, r.t).map((k, i) => k === 0 ? prev[i] : k === 1 ? null : r.pal[k - 2])); }
  // finishes: run lists (one for all frames, or one per frame); an early whole-piece name means every tile
  if (r.x) frameList.forEach((fr, f) => { const fx = typeof r.x === "string" && FIN_CODE[r.x] ? null : unrle(Array.isArray(r.x) ? r.x[f] : r.x, r.t);
    for (let i = 0; i < fr.length; i++) if (fr[i]) fr[i] = withFin(fr[i], fx ? FIN_BY_NUM[fx[i]] : r.x); });
  return { grid: g, colors: frameList[0], frames: frameList, delay: r.d || 250 };
}

export { GRIDS, getGrid, drawArt, decodeRecipe };
