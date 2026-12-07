/* logoart – a customer's logo turned into a printed sign: cleaning the picture, finding its parts, building the two layers.
   Used by the sign product and by any product that carries a logo (the reception counter). */
import { siteLogo } from './project.js';
/* the picture shown before a logo is uploaded: the site's own logo, as a finished sign would carry it. Loaded once, with CORS, so pictures can still be saved */
let brandImg = null; const brandWait = [];
export const whenBrand = f => { if (!brandImg) brandWait.push(f); };
if (typeof Image !== 'undefined') { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { brandImg = im; brandWait.splice(0).forEach(f => { try { f(); } catch (e) {} }); }; im.src = siteLogo(); }
export function sample() {
  if (brandImg) return brandImg;
  const c = document.createElement('canvas'); c.width = 640; c.height = 260; const x = c.getContext('2d');   /* a plain plate for the moment the logo is still on its way */
  x.fillStyle = '#1c1c1a'; x.fillRect(40, 40, 560, 180); return c;
}
/* ---- cleaning the picture -------------------------------------------------------------------------------------------
   What the customer uploads is rarely a clean logo file. clean() returns a canvas where everything that is not logo is transparent:
     keep  – the picture has its own transparency: nothing to do
     flat  – a logo on one plain colour (white paper, a coloured square): that colour is removed, also where it is enclosed (the eye of an O)
     lines – a drawing or a stamp photographed on paper, cloth or a wall, with shadows and uneven light: every point is compared with the
             brightness AROUND it, so a shadow is background and only the dark lines stay
   auto picks: transparency → keep; an even border → flat; anything else → lines. */
export const BG = { auto: 'אוטומטי', flat: 'רקע בצבע אחיד', lines: 'קווים בלבד (צילום של ציור)', keep: 'בלי ניקוי' };
const cleaned = new WeakMap();
export function cleanLogo(img, mode = 'auto') {
  let per = cleaned.get(img); if (!per) cleaned.set(img, per = {}); if (per[mode]) return per[mode];
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = Math.min(1, 1400 / Math.max(iw, ih)), w = Math.max(8, Math.round(iw * k)), h = Math.max(8, Math.round(ih * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
  let id; try { id = x.getImageData(0, 0, w, h); } catch (e) { c._mode = 'keep'; return per[mode] = c; }
  const d = id.data, n = w * h; let clear = 0; for (let i = 0; i < n; i++) if (d[i * 4 + 3] < 200) clear++;
  let m = mode;
  if (m === 'auto') { if (clear > n * .02) m = 'keep'; else {                         /* how even is the border? */
      let sr = 0, sg = 0, sb = 0, q = 0; const B = []; const add = i => { B.push(i); sr += d[i * 4]; sg += d[i * 4 + 1]; sb += d[i * 4 + 2]; q++; };
      for (let i = 0; i < w; i += 2) { add(i); add((h - 1) * w + i); } for (let j = 0; j < h; j += 2) { add(j * w); add(j * w + w - 1); }
      sr /= q; sg /= q; sb /= q; let off = 0; B.forEach(i => { if (Math.abs(d[i * 4] - sr) + Math.abs(d[i * 4 + 1] - sg) + Math.abs(d[i * 4 + 2] - sb) > 42) off++; });
      m = off < q * .06 ? 'flat' : 'lines'; } }
  if (m === 'flat') {                                                                 /* the commonest colour of the border is the background */
    const cnt = new Map(); const key = i => (d[i * 4] >> 3) << 10 | (d[i * 4 + 1] >> 3) << 5 | d[i * 4 + 2] >> 3; const see = i => cnt.set(key(i), (cnt.get(key(i)) || 0) + 1);
    for (let i = 0; i < w; i++) { see(i); see((h - 1) * w + i); } for (let j = 0; j < h; j++) { see(j * w); see(j * w + w - 1); }
    let best = 0, bk = 0; cnt.forEach((v, kk) => { if (v > best) { best = v; bk = kk; } });
    const br = (bk >> 10 & 31) * 8 + 4, bg = (bk >> 5 & 31) * 8 + 4, bb = (bk & 31) * 8 + 4;
    for (let i = 0; i < n; i++) { const df = Math.abs(d[i * 4] - br) + Math.abs(d[i * 4 + 1] - bg) + Math.abs(d[i * 4 + 2] - bb); d[i * 4 + 3] = df < 40 ? 0 : df < 90 ? Math.round((df - 40) / 50 * 255) : 255; }
  } else if (m === 'lines') {
    const L = new Float32Array(n), A = new Float32Array(n), T = new Float32Array(n); for (let i = 0; i < n; i++) A[i] = L[i] = d[i * 4] * .299 + d[i * 4 + 1] * .587 + d[i * 4 + 2] * .114;
    const rr = Math.max(6, Math.round(Math.max(w, h) / 28));                           /* the light around a point: a wide blur of the brightness */
    const pass = (src, dst, len, lines, at) => { for (let l = 0; l < lines; l++) { let sum = 0, cn = 0; for (let i = 0; i <= rr && i < len; i++) { sum += src[at(l, i)]; cn++; }
      for (let i = 0; i < len; i++) { dst[at(l, i)] = sum / cn; const e = i + rr + 1, o = i - rr; if (e < len) { sum += src[at(l, e)]; cn++; } if (o >= 0) { sum -= src[at(l, o)]; cn--; } } } };
    for (let k2 = 0; k2 < 2; k2++) { pass(A, T, w, h, (l, i) => l * w + i); pass(T, A, h, w, (l, i) => i * w + l); }
    const ink = new Uint8Array(n); for (let i = 0; i < n; i++) { const need = Math.max(26, A[i] * .24); const df = A[i] - L[i]; ink[i] = df > need ? 255 : df > need * .6 ? Math.round((df - need * .6) / (need * .4) * 255) : 0; }
    /* specks: a point with almost no ink round it is dirt, not line */
    for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const p = j * w + i; if (!ink[p]) { d[p * 4 + 3] = 0; continue; } let nb = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (ink[p + b * w + a] > 120) nb++; d[p * 4 + 3] = nb >= 4 ? ink[p] : 0; }
    for (let i = 0; i < w; i++) { d[i * 4 + 3] = 0; d[((h - 1) * w + i) * 4 + 3] = 0; } for (let j = 0; j < h; j++) { d[j * w * 4 + 3] = 0; d[(j * w + w - 1) * 4 + 3] = 0; }
    for (let i = 0; i < n; i++) if (d[i * 4 + 3]) { const s = Math.min(1, 40 / Math.max(1, L[i])); d[i * 4] *= s; d[i * 4 + 1] *= s; d[i * 4 + 2] *= s; }   /* the line itself: its own colour, deepened, so a grey pencil line reads */
  }
  x.putImageData(id, 0, 0); c._mode = m; return per[mode] = c;
}
/* the cleaned picture as a mask on a grid: what is logo and what is not */
function readLogo(img) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = 640 / Math.max(iw, ih), w = Math.max(8, Math.round(iw * k)), h = Math.max(8, Math.round(ih * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
  const n = w * h, m = new Uint8Array(n); let d; try { d = x.getImageData(0, 0, w, h).data; } catch (e) { m.fill(1); return { m, w, h, box: [0, 0, w, h] }; }
  for (let i = 0; i < n; i++) m[i] = d[i * 4 + 3] > 70 ? 1 : 0;
  let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (m[j * w + i]) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
  if (x1 < 0) { x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1; m.fill(1); }
  return { m, w, h, box: [x0, y0, x1 + 1, y1 + 1] };
}
/* grow the mask by about r cells with a round, even margin: the mask is blurred three times (close to a Gaussian) and cut at a low level.
   Narrow gaps between letters close, so the body comes out as one calm shape rather than following every notch */
function grow(m, w, h, r) {
  const rr = Math.max(1, Math.round(r * .62)), n = w * h; let a = new Float32Array(n), t = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = m[i];
  const pass = (src, dst, len, lines, at) => { for (let l = 0; l < lines; l++) { let sum = 0; const win = rr * 2 + 1;
    for (let i = -rr; i <= rr; i++) sum += i >= 0 && i < len ? src[at(l, i)] : 0;
    for (let i = 0; i < len; i++) { dst[at(l, i)] = sum / win; const o = i - rr, e = i + rr + 1; sum += (e < len ? src[at(l, e)] : 0) - (o >= 0 ? src[at(l, o)] : 0); } } };
  for (let k = 0; k < 3; k++) { pass(a, t, w, h, (l, i) => l * w + i); pass(t, a, h, w, (l, i) => i * w + l); }
  const o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = a[i] > .035 ? 1 : 0;
  /* two cells that touch only by a corner would let the outline walk cross itself and lose a part of the body: the corner is filled */
  for (let again = 1, g = 0; again && g < 6; g++) { again = 0; for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { const A = o[j * w + i], B = o[j * w + i + 1], C = o[(j + 1) * w + i], D = o[(j + 1) * w + i + 1];
    if (A && D && !B && !C) { o[j * w + i + 1] = 1; again = 1; } else if (B && C && !A && !D) { o[j * w + i] = 1; again = 1; } } }
  return o;
}
/* the outlines of a mask as closed polygons in cell-corner coordinates: every body with the holes inside it (the eye of an O, of an A).
   cap – how far the line may be smoothed: little for letters, so thin strokes stay; more for a plate behind them */
function outlines(m, w, h, cap = 6) {
  const at = (i, j) => (i < 0 || j < 0 || i >= w || j >= h ? 0 : m[j * w + i]), next = new Map(), key = (x, y) => x + ',' + y;
  const edge = (x0, y0, x1, y1) => { const k = key(x0, y0); (next.get(k) || next.set(k, []).get(k)).push([x1, y1]); };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (at(i, j)) {          /* walk with the filled cell on the left */
    if (!at(i, j - 1)) edge(i + 1, j, i, j); if (!at(i + 1, j)) edge(i + 1, j + 1, i + 1, j); if (!at(i, j + 1)) edge(i, j + 1, i + 1, j + 1); if (!at(i - 1, j)) edge(i, j, i, j + 1); }
  const outer = [], holes = [];
  for (const [k0, list] of next) while (list.length) { const [sx, sy] = k0.split(',').map(Number), loop = [[sx, sy]]; let [cx, cy] = list.pop(), guard = 0;
    while ((cx !== sx || cy !== sy) && guard++ < 400000) { loop.push([cx, cy]); const l = next.get(key(cx, cy)); if (!l || !l.length) break; [cx, cy] = l.pop(); }
    let A = 0; for (let i = 0; i < loop.length; i++) { const p = loop[i], q = loop[(i + 1) % loop.length]; A += p[0] * q[1] - q[0] * p[1]; }
    if (A < 0 && loop.length >= 16) outer.push(loop); else if (A > 0 && loop.length >= 12) holes.push(loop); }   /* y runs down: a negative area here is an outer outline */
  const inside = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j];
    if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const bodies = outer.map(o => ({ raw: o, outer: smooth(o, cap), holes: [] }));
  for (const hl of holes) { const pt = [hl[0][0] + .5, hl[0][1] + .5], own = bodies.filter(b => inside(pt, b.raw)).sort((x, y) => x.raw.length - y.raw.length)[0]; if (own) { const sm = smooth(hl, cap); if (sm.length >= 6) own.holes.push(sm); } }
  return bodies.filter(b => b.outer.length >= 6);
}
/* stair steps of the grid → a soft line: every unit step is kept, the line is averaged along itself twice, then thinned */
function smooth(loop, cap = 6) {
  let p = loop; const n = p.length; if (n < 12) return p;
  const R = Math.max(1, Math.min(cap, Math.round(n / 60)));
  for (let k = 0; k < 2; k++) { const q = new Array(n); for (let i = 0; i < n; i++) { let x = 0, y = 0; for (let d = -R; d <= R; d++) { const c = p[(i + d + n * 4) % n]; x += c[0]; y += c[1]; } q[i] = [x / (R * 2 + 1), y / (R * 2 + 1)]; } p = q; }
  const step = Math.max(1, Math.round(R * .8)); return p.filter((_, i) => i % step === 0);
}

/* The sign itself, as a group: bottom edge at y = 0, centred in x and in z.
   o: { shape, relief (metres: the logo as a thin flat layer; none = raised parts), long (metres of the longest side), maxH (metres, optional), depth (metres), side (colour), metal, face (colour), lit, tone, bg (cleaning mode) } */
export function makeSign(THREE, img, o) {
  const G = new THREE.Group(), shp = o.shape || 'outline', pic = cleanLogo(img, o.bg || 'auto'), L = readLogo(pic);
  { const img = pic;
      const [bx0, by0, bx1, by1] = L.box, lw = bx1 - bx0, lh = by1 - by0;
      /* Two layers, as such signs are printed: the logo's own parts, thickened a little so thin strokes can be printed, stand raised in their own colours;
         behind them a back plate. outline – the plate hugs the logo closely (the same parts, thickened more, so they join);
         letters – no plate, every part is its own body; rect / round / circle – a plate of a fixed shape */
      const mg = Math.max(8, Math.round(Math.max(lw, lh) * .05)), W = L.w + mg * 4, H = L.h + mg * 4, big = new Uint8Array(W * H), off = mg * 2;
      for (let j = 0; j < L.h; j++) for (let i = 0; i < L.w; i++) if (L.m[j * L.w + i]) big[(j + off) * W + i + off] = 1;
      const shift = b => ({ outer: b.outer.map(([x, y]) => [x - off, y - off]), holes: b.holes.map(hl => hl.map(([x, y]) => [x - off, y - off])) });
      const fat = Math.max(1, Math.round(Math.max(lw, lh) * .0018));
      const parts = outlines(grow(big, W, H, fat), W, H, 2).map(shift);
      let plate = [];
      if (shp === 'outline') plate = outlines(grow(big, W, H, Math.max(5, Math.round(Math.max(lw, lh) * .026))), W, H, 5).map(shift).map(b => ({ outer: b.outer, holes: [] }));
      else if (shp !== 'letters') { const pad = Math.max(10, Math.round(Math.max(lw, lh) * .1)), x0 = bx0 - pad, y0 = by0 - pad, x1 = bx1 + pad, y1 = by1 + pad, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, pts = [];
        if (shp === 'circle') { const r = Math.hypot(lw, lh) / 2 + pad * .6; for (let i = 0; i < 72; i++) { const a = -i / 72 * Math.PI * 2; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } }
        else { const r = shp === 'round' ? Math.min(x1 - x0, y1 - y0) * .22 : .01, q = (ox, oy, a0) => { for (let i = 0; i <= 8; i++) { const a = a0 - i / 8 * Math.PI / 2; pts.push([ox + Math.cos(a) * r, oy + Math.sin(a) * r]); } };
          q(x1 - r, y0 + r, 0); q(x0 + r, y0 + r, -Math.PI / 2); q(x0 + r, y1 - r, -Math.PI); q(x1 - r, y1 - r, -Math.PI * 1.5); }
        plate = [{ outer: pts, holes: [] }]; }
      if (!parts.length && !plate.length) plate = [{ outer: [[bx0, by0], [bx0, by1], [bx1, by1], [bx1, by0]], holes: [] }];
      let X0 = 1e9, Y0 = 1e9, X1 = -1e9, Y1 = -1e9; [...plate, ...parts].forEach(b => b.outer.forEach(([x, y]) => { if (x < X0) X0 = x; if (x > X1) X1 = x; if (y < Y0) Y0 = y; if (y > Y1) Y1 = y; }));
      const cw = X1 - X0, ch = Y1 - Y0, k = Math.min(o.long / Math.max(cw, ch), (o.maxH || 1e9) / ch), dz = o.depth * (k * Math.max(cw, ch) / o.long), mx = (X0 + X1) / 2;
      /* the colours of the raised parts: the logo itself, spread a little past its edge so the thickened rim takes the neighbouring colour and not a pale fringe */
      const fc = document.createElement('canvas'), fk = 1400 / Math.max(cw, ch); fc.width = Math.max(8, Math.round(cw * fk)); fc.height = Math.max(8, Math.round(ch * fk)); const fx = fc.getContext('2d');
      fx.fillStyle = '#1b1b1c'; fx.fillRect(0, 0, fc.width, fc.height);
      const dx0 = (0 - X0) * fk, dy0 = (0 - Y0) * fk, sp = Math.max(2, fat * fk * 1.6);
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; fx.drawImage(img, dx0 + Math.cos(a) * sp, dy0 + Math.sin(a) * sp, L.w * fk, L.h * fk); }
      fx.drawImage(img, dx0, dy0, L.w * fk, L.h * fk);
      const tex = new THREE.CanvasTexture(fc); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
            const face = new THREE.MeshStandardMaterial({ map: tex, roughness: .5, ...(o.lit ? { emissive: o.tone, emissiveMap: tex, emissiveIntensity: 1.25 } : {}) });
      const side = new THREE.MeshStandardMaterial({ color: o.side, roughness: .5, metalness: o.metal || .05 });
      const ground = new THREE.MeshStandardMaterial({ color: new THREE.Color(o.face), roughness: .6, ...(o.lit && o.relief ? { emissive: o.tone, emissiveIntensity: .85 } : {}) });
      const P = ([x, y]) => new THREE.Vector2((x - mx) * k, (Y1 - y) * k);
      const shapeOf = b => { const s = new THREE.Shape(b.outer.map(P)); b.holes.forEach(hl => s.holes.push(new THREE.Path(hl.map(P)))); return s; };
      const slab = (b, z0, z1, top, textured) => { const s = shapeOf(b), d = z1 - z0;
        const body = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 4 }), side); body.position.set(0, 0, z0); body.castShadow = body.receiveShadow = true; G.add(body);
        const fg = new THREE.ShapeGeometry(s); if (textured) { const uv = fg.attributes.uv, pos = fg.attributes.position; for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) / k + mx - X0) / cw, pos.getY(i) / k / ch); uv.needsUpdate = true; }
        const f = new THREE.Mesh(fg, top); f.position.set(0, 0, z1 + .0012); f.receiveShadow = true; G.add(f); };
      const zb = -dz / 2, zm = !plate.length ? zb : o.relief ? dz / 2 - Math.min(dz * .5, o.relief * (k * Math.max(cw, ch) / o.long)) : zb + dz * .55;   /* o.relief: the logo is a thin layer on a full box (printed face down); without it the parts stand out */                         /* the plate takes a little over half the depth, the raised parts the rest */
      plate.forEach(b => slab(b, zb, zm, ground, false));
      parts.forEach(b => slab(b, zm, dz / 2, face, true));
    G.userData = { w: cw * k, h: ch * k, d: dz, mode: pic._mode };
  }
  return G;
}
export const dropSign = g => g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
