/* Textures. Decors either come from a supplier photo (def.img, catalogs/…) or are drawn in code (wood, stone, marble, solid).
   Fabric weave is drawn in code. */
const ROOT = new URL('../', import.meta.url);
const imgCache = {};
function loadImg(src, cb) {
  let e = imgCache[src];
  if (!e) { e = imgCache[src] = { img: new Image(), ok: false, cbs: [] }; e.img.crossOrigin = 'anonymous';
    e.img.onload = () => { e.ok = true; e.cbs.splice(0).forEach(f => f(e.img)); }; e.img.src = new URL('catalogs/' + src, ROOT).href; }
  if (e.ok) cb(e.img); else e.cbs.push(cb);
}
/* a photo swatch is drawn 2×2 with mirrored copies: no seams where it repeats */
function photoTop(def, N) {
  const c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'); x.fillStyle = def.base || '#ccc'; x.fillRect(0, 0, N, N);
  loadImg(def.img, img => {
    const h = N / 2;
    /* top-left as is, top-right mirrored in x, bottom-left mirrored in y, bottom-right both */
    for (const [sx, sy, tx, ty] of [[1, 1, 0, 0], [-1, 1, N, 0], [1, -1, 0, N], [-1, -1, N, N]]) { x.save(); x.translate(tx, ty); x.scale(sx, sy); x.drawImage(img, 0, 0, h, h); x.restore(); }
    if (c.__tex) c.__tex.needsUpdate = true;
    (c.__on || []).forEach(f => f());
  });
  return c;
}
/* texture for a decor, updated when its photo arrives */
export function topTexture(THREE, def, N) {
  const cv = genTop(def, N), tex = new THREE.CanvasTexture(cv); cv.__tex = tex; return tex;
}
/* The texture of a table top. Unlike the small repeating swatch used on carcasses, a top is one big board:
   – the grain of a wood decor runs along the top's length and is stretched along the grain, as on a real board;
   – a veined stone (marble) is redrawn as one slab about 2.6 m long, veins flowing along the length, in the colours measured from the supplier's photo.
     Mirroring a small marble swatch would turn its veins into V and diamond shapes.
   alongV: the top's length lies on the geometry's second UV axis (a return, which runs front to back). UVs are expected in metres, centred on the top. */
export function slabTexture(THREE, def, alongV, aniso) {
  const W = 1536, H = 768, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); x.fillStyle = def.base || '#ccc'; x.fillRect(0, 0, W, H);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping; tex.anisotropy = aniso || 1; tex.center.set(.5, .5); tex.offset.set(.5, .5);
  /* lenOnX: the board's length runs along the canvas's x. along / across: metres one canvas covers along and across the grain */
  const lay = (lenOnX, along, across) => { tex.rotation = lenOnX === !alongV ? 0 : Math.PI / 2; if (alongV) tex.repeat.set(1 / across, 1 / along); else tex.repeat.set(1 / along, 1 / across); tex.needsUpdate = true; };
  if (!def.img) { x.drawImage(genTop(def, 1024), 0, 0, W, H); lay(true, def.kind === 'wood' ? 1.8 : 2.4, def.kind === 'wood' ? .9 : 1.2); return tex; }
  lay(false, 1.2, 1.2);
  loadImg(def.img, img => {
    const st = def.kind === 'stone' ? veinStats(img) : null;
    if (st) { paintMarble(x, W, H, st, def.id); lay(true, 2.6, 1.3); return; }
    /* the photo's grain is upright: draw it mirrored 2 × 2 (no seams) and let the layout turn it along the length */
    const hw = W / 2, hh = H / 2;
    for (const [sx, sy, tx, ty] of [[1, 1, 0, 0], [-1, 1, W, 0], [1, -1, 0, H], [-1, -1, W, H]]) { x.save(); x.translate(tx, ty); x.scale(sx, sy); x.drawImage(img, 0, 0, hw, hh); x.restore(); }
    if (def.kind === 'wood') lay(false, 1.7, .8); else lay(false, 1.2, 1.2);
  });
  return tex;
}
/* is this stone photo a veined marble? Returns its ground colour, vein colour and how much of it is vein, or null for an even stone */
function veinStats(img) {
  const n = 72, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'); x.drawImage(img, 0, 0, n, n);
  let d; try { d = x.getImageData(0, 0, n, n).data; } catch (e) { return null; }
  const px = []; for (let i = 0; i < d.length; i += 4) px.push([d[i], d[i + 1], d[i + 2], .3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2]]);
  const ls = px.map(p => p[3]).sort((a, b) => a - b), med = ls[ls.length >> 1], mad = ls.map(l => Math.abs(l - med)).sort((a, b) => a - b)[ls.length >> 1];
  const thr = Math.max(26, mad * 3.2), avg = a => a.length ? [0, 1, 2].map(k => a.reduce((s, p) => s + p[k], 0) / a.length) : null;
  const dark = px.filter(p => p[3] < med - thr), light = px.filter(p => p[3] > med + thr), vein = dark.length >= light.length ? dark : light, frac = vein.length / px.length;
  if (frac < .006 || frac > .34) return null;
  const base = avg(px.filter(p => Math.abs(p[3] - med) <= Math.max(8, mad * 1.5))), srt = vein.slice().sort((p, q) => Math.abs(q[3] - med) - Math.abs(p[3] - med)), vc = avg(srt.slice(0, Math.max(3, Math.round(srt.length * .35))));   /* the vein's own colour: its strongest third, not its soft edges */
  /* a second, softer tone between ground and vein, for clouding */
  return { base, vein: vc, frac, cloud: mad };
}
function paintMarble(x, W, H, st, id) {
  const img = x.createImageData(W, H), d = img.data, A = st.base, B = st.vein;
  let seed = 0; for (const ch of String(id || 'm')) seed = (seed * 31 + ch.charCodeAt(0)) % 997;
  const P = 4096, so = seed * 1.37, bold = Math.min(1, st.frac / .14), sharp = 26 - 16 * bold, cloud = Math.min(.5, st.cloud / 40 + .1);
  /* a ridge: 1 on the line where the warped coordinate crosses a whole number */
  const ridge = (t, k) => Math.pow(1 - Math.abs(2 * (t - Math.floor(t)) - 1), k);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const X = i / W * 2.6 + so, Y = j / H * 1.3 + so * .5;
    const w1 = fbm(X * .7, Y * 1.6, P, P, 4), w2 = fbm(X * 1.9 + 31, Y * 3.1 + 7, P, P, 3);
    /* main veins: long lines along X that wander up and down – a crisp core with a little softness beside it; bold marbles get broad ones too */
    const mt = Y * 1.15 + w1 * 2.4 + w2 * .35, m = Math.max(ridge(mt, sharp) * .7, ridge(mt, sharp * 5), bold > .5 ? ridge(mt, 7) * (bold - .5) * 1.6 : 0);
    /* thin branches leaving them at a shallow angle, and hairlines */
    const b1 = ridge((Y + X * .32) * 2.3 + fbm(X * 1.1 + 9, Y * 2.2 + 3, P, P, 4) * 2.2, sharp * 4) * .8;
    const b2 = ridge((Y - X * .21) * 3.4 + fbm(X * 1.5 + 77, Y * 2.7 + 41, P, P, 3) * 1.8, sharp * 7) * .55;
    /* veins come and go along their run */
    const fade = Math.min(1, Math.max(0, (fbm(X * .9 + 5, Y * 1.3 + 11, P, P, 3) - .3) * 4.5)), fade2 = Math.min(1, Math.max(0, (fbm(X * 1.4 + 55, Y * 1.8 + 23, P, P, 3) - .38) * 5));
    let t = Math.min(1, m * 1.15 * fade + b1 * fade2 + b2 * fade);
    t = Math.min(1, t + ridge(mt, sharp * .3) * .07 * fade);
    const cl = (fbm(X * 1.2 + 3, Y * 1.7 + 19, P, P, 5) - .5) * cloud, gr = (hash(i, j) - .5) * .02;
    const k = (j * W + i) * 4;
    for (let c2 = 0; c2 < 3; c2++) { const g = A[c2] + (B[c2] - A[c2]) * (t + Math.max(0, cl) * .35); d[k + c2] = Math.max(0, Math.min(255, g * (1 + Math.min(0, cl) * .25 + gr))); }
    d[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
}
export function hash(x, y) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
export function vn(x, y, px, py) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const X0 = ((xi % px) + px) % px, X1 = (X0 + 1) % px, Y0 = ((yi % py) + py) % py, Y1 = (Y0 + 1) % py;
  const a = hash(X0, Y0), b = hash(X1, Y0), c = hash(X0, Y1), d = hash(X1, Y1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, px, py, oct) { let s = 0, a = .5, f = 1; for (let i = 0; i < oct; i++) { s += a * vn(x * f, y * f, px * f, py * f); a *= .5; f *= 2; } return s; }
export const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };

export function genTop(def, N) {
  if (def.img) return photoTop(def, N);
  const c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'), img = x.createImageData(N, N), d = img.data;
  const A = hexRgb(def.base), B = hexRgb(def.dark || def.base);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N; let t, r, g, b;
    if (def.kind === 'wood') {
      const warp = fbm(u * 2, v * 5, 2, 5, 4) * 3.2 + fbm(u * 6, v * 2, 6, 2, 2) * .8;
      const ring = v * 26 + warp; const f = ring - Math.floor(ring);
      const late = Math.pow(f, 5);
      const streak = fbm(u * 1.5, v * 220, 1.5, 220, 3);
      const fine = vn(u * 6, v * 700, 6, 700);
      const pore = vn(u * 300, v * 1100, 300, 1100) > .9 ? .45 : 0;
      t = Math.max(0, Math.min(1, late * .55 + (streak - .5) * .7 + (fine - .5) * .25 + pore * .45 + .18));
    } else if (def.kind === 'stone') {
      const n1 = fbm(u * 6, v * 6, 6, 6, 5), sp = hash(i, j * 7) > .985 ? .5 : 0;
      t = .25 + (n1 - .5) * .9 + sp * .4 + (hash(i * 3, j) - .5) * .08;
    } else if (def.kind === 'marble') {
      const w = fbm(u * 4, v * 4, 4, 4, 5) * 7;
      const s = Math.abs(Math.sin((u * 2 + v) * Math.PI * 2 + w));
      t = Math.pow(1 - s, 14) * .9 + fbm(u * 10, v * 10, 10, 10, 3) * .12;
      r = A[0] - t * 120; g = A[1] - t * 118; b = A[2] - t * 112;
    } else {
      t = (fbm(u * 16, v * 16, 16, 16, 3) - .5) * .12 + (hash(i, j) - .5) * .05;
      r = A[0] * (1 + t); g = A[1] * (1 + t); b = A[2] * (1 + t);
    }
    if (r === undefined) { r = A[0] + (B[0] - A[0]) * t; g = A[1] + (B[1] - A[1]) * t; b = A[2] + (B[2] - A[2]) * t; }
    const k = (j * N + i) * 4; d[k] = r; d[k + 1] = g; d[k + 2] = b; d[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  if (def.cracks) {
    x.strokeStyle = 'rgba(60,38,20,.55)'; x.lineCap = 'round';
    for (let k = 0; k < 70; k++) {
      const y0 = hash(k, 3) * N, x0 = hash(k, 7) * N, len = (40 + hash(k, 9) * 220) * N / 1024;
      x.lineWidth = (1 + hash(k, 11) * 2.2) * N / 1024;
      for (const ox of [0, -N, N]) for (const oy of [0, -N, N]) {
        x.beginPath(); x.moveTo(x0 + ox, y0 + oy);
        for (let s = 1; s <= 8; s++) x.lineTo(x0 + ox + len * s / 8, y0 + oy + (hash(k, s) - .5) * 4 * N / 1024);
        x.stroke();
      }
    }
  }
  return c;
}

export function genWeave(N) {
  const c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'), img = x.createImageData(N, N), d = img.data;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const wx = (i % 6) < 3, wy = (j % 6) < 3;
    const t = 222 + ((wx ^ wy) ? 16 : -6) + (hash(i, j) - .5) * 34 + (fbm(i / N * 24, j / N * 24, 24, 24, 2) - .5) * 30;
    const k = (j * N + i) * 4; d[k] = d[k + 1] = d[k + 2] = Math.max(150, Math.min(255, t)); d[k + 3] = 255;
  }
  x.putImageData(img, 0, 0); return c;
}

const thumbCache = {};
export function thumbTop(def) {
  if (def.thumb) return new URL('catalogs/' + def.thumb, ROOT).href;
  if (thumbCache[def.id]) return thumbCache[def.id];
  const src = genTop(def, 160), c = document.createElement('canvas'); c.width = c.height = 80;
  c.getContext('2d').drawImage(src, 0, 0, 160, 160, 0, 0, 80, 80);
  return thumbCache[def.id] = c.toDataURL('image/jpeg', .85);
}
let weaveURL = null;
export function fabThumb(hex) {
  if (!weaveURL) weaveURL = genWeave(48).toDataURL();
  return `url(${weaveURL}),linear-gradient(${hex},${hex})`;
}

/* The surface finish of a board (Makor: יער, מטריקס, בטון) as relief: a grey height picture used as the material's bump map, with the roughness that goes with it.
   forest – the open pores of wood, fine streaks running along the board; matrix – a fine woven grid, matt; concrete – a mineral grain with small pits, the mattest.
   perM: how many times the picture repeats in a metre (UVs are in metres). Made once per finish and cloned per material */
const FIN = {};
export function finishRelief(THREE, fin, alongV) {
  if (!fin || !['forest', 'matrix', 'concrete'].includes(fin) || typeof document === 'undefined') return null;
  if (!FIN[fin]) { const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); x.fillStyle = '#808080'; x.fillRect(0, 0, N, N);
    if (fin === 'forest') { for (let i = 0; i < 2600; i++) { const y = hash(i, 7) * N, x0 = hash(i, 13) * N, L = 18 + hash(i, 29) * 90, d = hash(i, 41); x.strokeStyle = d < .7 ? `rgba(0,0,0,${.18 + d * .5})` : `rgba(255,255,255,${.1 + (d - .7) * .5})`; x.lineWidth = .7 + hash(i, 53) * 1.3;
        for (const ox of [0, -N]) { x.beginPath(); x.moveTo(x0 + ox, y); x.bezierCurveTo(x0 + ox + L * .3, y + (hash(i, 61) - .5) * 3, x0 + ox + L * .7, y + (hash(i, 67) - .5) * 3, x0 + ox + L, y); x.stroke(); } } }
    else if (fin === 'matrix') { const st = 32; for (let i = 0; i < N; i += st) { x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(i, 0, 5, N); x.fillRect(0, i, N, 5); x.fillStyle = 'rgba(255,255,255,.38)'; x.fillRect(i + 7, 0, 5, N); x.fillRect(0, i + 7, N, 5); } }   /* a woven grid, about 4 mm a cell */
    else { const im = x.getImageData(0, 0, N, N), d = im.data; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const v = 128 + (fbm(i / 9, j / 9, N / 9, N / 9, 4) - .5) * 150 + (hash(i, j) - .5) * 46, pit = hash(i >> 1, (j >> 1) + 977) > .985 ? -80 : 0, k = (j * N + i) * 4, g = Math.max(0, Math.min(255, v + pit)); d[k] = d[k + 1] = d[k + 2] = g; } x.putImageData(im, 0, 0); }
    /* the same picture as light: only what stands above the mid grey, so the pattern shows faintly whatever the lighting, on dark boards too */
    const lc = document.createElement('canvas'); lc.width = lc.height = N; const lx = lc.getContext('2d'), si = x.getImageData(0, 0, N, N), so = lx.createImageData(N, N);
    for (let k = 0; k < si.data.length; k += 4) { const g = Math.max(0, si.data[k] - 128) * 2; so.data[k] = so.data[k + 1] = so.data[k + 2] = g; so.data[k + 3] = 255; } lx.putImageData(so, 0, 0);
    FIN[fin] = { lcv: lc, light: fin === 'forest' ? .1 : fin === 'matrix' ? .22 : .3, cv: c, perM: fin === 'forest' ? 3.2 : fin === 'matrix' ? 14 : 2.6, scale: fin === 'forest' ? 1.5 : fin === 'matrix' ? 2.2 : 3.5, rough: fin === 'forest' ? .68 : fin === 'matrix' ? .8 : .9 }; }
  const F = FIN[fin], tex = new THREE.CanvasTexture(F.cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(F.perM, F.perM); if (alongV) { tex.center.set(.5, .5); tex.rotation = Math.PI / 2; } tex.anisotropy = 4;
  const lt = new THREE.CanvasTexture(F.lcv); lt.wrapS = lt.wrapT = THREE.RepeatWrapping; lt.repeat.copy(tex.repeat); lt.center.copy(tex.center); lt.rotation = tex.rotation; lt.colorSpace = THREE.SRGBColorSpace;
  return { tex, scale: F.scale, rough: F.rough, lt, light: F.light };
}
