/* sign – a 3D-printed logo sign for indoors (a business logo, a house or entrance sign), with or without a light inside.
   The customer uploads a logo (PNG, JPG, SVG, WEBP). It stays in the browser: nothing is uploaded to a server.
   Shapes: outline – the sign is cut round the logo with a margin, as one body; letters – every separate part of the logo is its own body
   (printed one by one, for sizes larger than the printer's bed); rect / round / circle – a plate of a fixed shape with the logo on it.
   The picture on screen is drawn at one comfortable size whatever the real size; the dimension labels carry the real centimetres.
   Owner's facts: printer bed 350 × 325 × 320 mm; larger signs are printed in parts or letter by letter and priced by quote. */
import { siteLogo } from '../engine/project.js';
const BED = 35;                                   /* cm: the longest single piece */
const SHAPES = { outline: 'בקו המתאר של הלוגו', letters: 'כל אות בנפרד', rect: 'לוחית מלבנית', round: 'לוחית מעוגלת', circle: 'לוחית עגולה' };
const SIDES = { black: ['שחור', 0x151517], white: ['לבן', 0xf2f1ee], grey: ['אפור', 0x8a8c90], silver: ['כסוף', 0xb9c0c8] };
const FACES = { white: ['לבן', '#f4f3f0'], black: ['שחור', '#161618'] };
const LIGHTS = { none: 'בלי תאורה', warm: 'תאורה פנימית, לבן חם', cool: 'תאורה פנימית, לבן קר' };
const MOUNTS = { wall: 'תלייה על קיר', stand: 'עמידה על בסיס' };
const pick = (T, v, d) => (v in T ? v : d);
const files = () => (typeof window !== 'undefined' && window.__mrcfgFiles) || {};

/* the picture shown before a logo is uploaded: the site's own logo, as a finished sign would carry it. Loaded once, with CORS, so pictures can still be saved */
let brandImg = null; const brandWait = [];
if (typeof Image !== 'undefined') { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { brandImg = im; brandWait.splice(0).forEach(f => { try { f(); } catch (e) {} }); }; im.src = siteLogo(); }
function sample() {
  if (brandImg) return brandImg;
  const c = document.createElement('canvas'); c.width = 640; c.height = 260; const x = c.getContext('2d');   /* a plain plate for the moment the logo is still on its way */
  x.fillStyle = '#1c1c1a'; x.fillRect(40, 40, 560, 180); return c;
}
/* the logo as a mask on a small grid: what is logo and what is background. A picture with transparency is read by it; one without, by its corner colour */
function readLogo(img) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = 420 / Math.max(iw, ih), w = Math.max(8, Math.round(iw * k)), h = Math.max(8, Math.round(ih * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, n = w * h, m = new Uint8Array(n); let clear = 0;
  for (let i = 0; i < n; i++) if (d[i * 4 + 3] < 200) clear++;
  if (clear > n * .02) for (let i = 0; i < n; i++) m[i] = d[i * 4 + 3] > 60 ? 1 : 0;
  else { const b = [d[0], d[1], d[2]]; for (let i = 0; i < n; i++) m[i] = Math.abs(d[i * 4] - b[0]) + Math.abs(d[i * 4 + 1] - b[1]) + Math.abs(d[i * 4 + 2] - b[2]) > 60 ? 1 : 0; }
  let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (m[j * w + i]) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
  if (x1 < 0) { x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1; m.fill(1); }
  return { m, w, h, box: [x0, y0, x1 + 1, y1 + 1], bg: clear > n * .02 ? null : [d[0], d[1], d[2]] };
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
/* the outer outlines of a mask as closed polygons in cell-corner coordinates (holes are left out: the body is solid) */
function outlines(m, w, h) {
  const at = (i, j) => (i < 0 || j < 0 || i >= w || j >= h ? 0 : m[j * w + i]), next = new Map(), key = (x, y) => x + ',' + y;
  const edge = (x0, y0, x1, y1) => { const k = key(x0, y0); (next.get(k) || next.set(k, []).get(k)).push([x1, y1]); };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (at(i, j)) {          /* walk with the filled cell on the left */
    if (!at(i, j - 1)) edge(i + 1, j, i, j); if (!at(i + 1, j)) edge(i + 1, j + 1, i + 1, j); if (!at(i, j + 1)) edge(i, j + 1, i + 1, j + 1); if (!at(i - 1, j)) edge(i, j, i, j + 1); }
  const loops = [];
  for (const [k0, list] of next) while (list.length) { const [sx, sy] = k0.split(',').map(Number), loop = [[sx, sy]]; let [cx, cy] = list.pop(), guard = 0;
    while ((cx !== sx || cy !== sy) && guard++ < 200000) { loop.push([cx, cy]); const l = next.get(key(cx, cy)); if (!l || !l.length) break; [cx, cy] = l.pop(); }
    let A = 0; for (let i = 0; i < loop.length; i++) { const p = loop[i], q = loop[(i + 1) % loop.length]; A += p[0] * q[1] - q[0] * p[1]; }
    if (A < 0 && loop.length >= 16) loops.push(loop); }                              /* y runs down: a negative area here is an outer outline */
  return loops.map(smooth).filter(l => l.length >= 6);
}
/* stair steps of the grid → a soft line: every unit step is kept, the line is averaged along itself twice, then thinned */
function smooth(loop) {
  let p = loop; const n = p.length; if (n < 12) return p;
  const R = Math.max(2, Math.min(6, Math.round(n / 60)));
  for (let k = 0; k < 2; k++) { const q = new Array(n); for (let i = 0; i < n; i++) { let x = 0, y = 0; for (let d = -R; d <= R; d++) { const c = p[(i + d + n * 4) % n]; x += c[0]; y += c[1]; } q[i] = [x / (R * 2 + 1), y / (R * 2 + 1)]; } p = q; }
  const step = Math.max(1, Math.round(R * .8)); return p.filter((_, i) => i % step === 0);
}

export const sign = {
  ui(product, cat, S) {
    const sh = () => pick(SHAPES, S.shape, 'outline'), lit = () => pick(LIGHTS, S.light, 'none') !== 'none', size = () => Math.max(10, Math.min(150, +S.size || 30));
    const parts = () => size() > BED || sh() === 'letters';
    return {
      metrics: () => ({ w: size(), h: Math.round(size() * (sign._ratio || .4)), d: +S.depth || 3 }),
      outputs: () => ({ dimtag: `${size()} ס״מ בצלע הארוכה<small>${SHAPES[sh()]} · ${LIGHTS[pick(LIGHTS, S.light, 'none')]}</small>`, summary: `שלט לוגו ${size()} ס״מ · ${lit() ? 'מואר' : 'בלי תאורה'}` }),
      toast: k => [k === 'logo' ? 'הלוגו נטען. הוא נשאר במכשיר שלכם' : k === 'size' ? (size() > BED ? `מעל ${BED} ס״מ השלט מודפס בחלקים` : 'המידה עודכנה') : k === 'light' ? 'התאורה עודכנה' : 'השלט עודכן'],
      sectionValue: k => ({ logo: S.logo ? String(S.logo).split('|')[0] : 'לא הועלה', shape: SHAPES[sh()], size: `${size()} ס״מ`, light: LIGHTS[pick(LIGHTS, S.light, 'none')], finish: `${SIDES[pick(SIDES, S.side, 'black')][0]} · ${MOUNTS[pick(MOUNTS, S.mount, 'wall')]}` })[k] || '',
      code: () => `${product.codePrefix || 'SGN'}-${sh().toUpperCase().slice(0, 3)}-${size()}-D${+S.depth || 3}-${lit() ? pick(LIGHTS, S.light, 'none').toUpperCase() : 'NL'}-${pick(SIDES, S.side, 'black').toUpperCase()}`,
      summary: () => [`שלט לוגו מודפס בתלת־ממד, ${SHAPES[sh()]}`, `צלע ארוכה ${size()} ס״מ, עומק ${+S.depth || 3} ס״מ`, LIGHTS[pick(LIGHTS, S.light, 'none')],
        `דופן ${SIDES[pick(SIDES, S.side, 'black')][0]}, רקע חזית ${FACES[pick(FACES, S.face, 'white')][0]}`, MOUNTS[pick(MOUNTS, S.mount, 'wall')],
        parts() ? (sh() === 'letters' ? 'כל אות מודפסת בנפרד' : `מעל ${BED} ס״מ: מודפס בחלקים`) : 'מודפס כיחידה אחת', S.logo ? `קובץ הלוגו: ${String(S.logo).split('|')[0]} (נשלח בוואטסאפ)` : 'הלוגו טרם הועלה']
    };
  },
  create({ THREE, scene, S }) {
    const G = new THREE.Group(), dims = new THREE.Group(); scene.add(G); scene.add(dims);
    let span = 1, box = { w: 1, h: .4, d: .1 }, lamp = null;
    const VIEW = 1.15;                                                                  /* metres on screen for the longest side */
    const build = () => {
      while (G.children.length) { const o = G.children[0]; G.remove(o); o.geometry && o.geometry.dispose(); }
      const img = files().logo || sample(), L = readLogo(img), shp = pick(SHAPES, S.shape, 'outline'), size = Math.max(10, Math.min(150, +S.size || 30));
      const depthCm = Math.max(1, Math.min(10, +S.depth || 3)), lit = pick(LIGHTS, S.light, 'none') !== 'none';
      const [bx0, by0, bx1, by1] = L.box, lw = bx1 - bx0, lh = by1 - by0;
      /* the body's outline(s), in grid cells */
      let loops, pad;
      if (shp === 'outline' || shp === 'letters') { pad = shp === 'letters' ? Math.max(3, Math.round(Math.max(lw, lh) * .012)) : Math.max(8, Math.round(Math.max(lw, lh) * .06)); const W = L.w + pad * 4, H = L.h + pad * 4, big = new Uint8Array(W * H);
        for (let j = 0; j < L.h; j++) for (let i = 0; i < L.w; i++) if (L.m[j * L.w + i]) big[(j + pad * 2) * W + i + pad * 2] = 1;
        loops = outlines(grow(big, W, H, pad), W, H).map(l => l.map(([x, y]) => [x - pad * 2, y - pad * 2])); }
      else { pad = Math.max(10, Math.round(Math.max(lw, lh) * .1)); const x0 = bx0 - pad, y0 = by0 - pad, x1 = bx1 + pad, y1 = by1 + pad, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, pts = [];
        if (shp === 'circle') { const r = Math.hypot(lw, lh) / 2 + pad * .6; for (let i = 0; i < 72; i++) { const a = -i / 72 * Math.PI * 2; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } }
        else { const r = shp === 'round' ? Math.min(x1 - x0, y1 - y0) * .22 : .01, q = (ox, oy, a0) => { for (let i = 0; i <= 8; i++) { const a = a0 - i / 8 * Math.PI / 2; pts.push([ox + Math.cos(a) * r, oy + Math.sin(a) * r]); } };
          q(x1 - r, y0 + r, 0); q(x0 + r, y0 + r, -Math.PI / 2); q(x0 + r, y1 - r, -Math.PI); q(x1 - r, y1 - r, -Math.PI * 1.5); }
        loops = [pts]; }
      if (!loops.length) loops = [[[bx0, by0], [bx0, by1], [bx1, by1], [bx1, by0]]];
      let X0 = 1e9, Y0 = 1e9, X1 = -1e9, Y1 = -1e9; loops.forEach(l => l.forEach(([x, y]) => { if (x < X0) X0 = x; if (x > X1) X1 = x; if (y < Y0) Y0 = y; if (y > Y1) Y1 = y; }));
      const cw = X1 - X0, ch = Y1 - Y0, k = VIEW / Math.max(cw, ch), dz = depthCm / size * VIEW, mx = (X0 + X1) / 2;
      sign._ratio = Math.min(cw, ch) / Math.max(cw, ch); box = { w: cw * k, h: ch * k, d: dz }; span = VIEW;
      /* the face: the logo on the chosen ground, lit from behind when the sign has a light */
      const fc = document.createElement('canvas'), fk = 1024 / Math.max(cw, ch); fc.width = Math.max(8, Math.round(cw * fk)); fc.height = Math.max(8, Math.round(ch * fk)); const fx = fc.getContext('2d');
      fx.fillStyle = FACES[pick(FACES, S.face, 'white')][1]; fx.fillRect(0, 0, fc.width, fc.height); fx.drawImage(img, (0 - X0) * fk, (0 - Y0) * fk, L.w * fk, L.h * fk);
      const tex = new THREE.CanvasTexture(fc); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const tone = pick(LIGHTS, S.light, 'none') === 'warm' ? 0xfff0d8 : 0xf0f6ff;
      const face = new THREE.MeshStandardMaterial({ map: tex, roughness: .55, ...(lit ? { emissive: tone, emissiveMap: tex, emissiveIntensity: .95 } : {}) });
      const side = new THREE.MeshStandardMaterial({ color: SIDES[pick(SIDES, S.side, 'black')][1], roughness: .5, metalness: pick(SIDES, S.side, 'black') === 'silver' ? .5 : .05 });
      const lift = pick(MOUNTS, S.mount, 'wall') === 'stand' ? .03 : .16;                /* a wall sign is shown a little off the floor */
      const P = ([x, y]) => new THREE.Vector2((x - mx) * k, (Y1 - y) * k);
      for (const l of loops) { const s = new THREE.Shape(l.map(P));
        const body = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: dz, bevelEnabled: false, curveSegments: 4 }), side); body.position.set(0, lift, -dz / 2); body.castShadow = body.receiveShadow = true; G.add(body);
        const fg = new THREE.ShapeGeometry(s), uv = fg.attributes.uv, pos = fg.attributes.position;
        for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) / k + mx - X0) / cw, pos.getY(i) / k / ch); uv.needsUpdate = true;
        const f = new THREE.Mesh(fg, face); f.position.set(0, lift, dz / 2 + .003); G.add(f); }
      if (pick(MOUNTS, S.mount, 'wall') === 'stand') { const b = new THREE.Mesh(new THREE.BoxGeometry(box.w * .7, .03, Math.max(dz * 1.6, .12)), side); b.position.set(0, .015, 0); b.castShadow = b.receiveShadow = true; G.add(b); }
      /* a lit sign is shown in a dimmed room, as a light box is judged: the stage goes dark and the sign glows */
      { const r = typeof document !== 'undefined' && document.getElementById('mrcfg'); if (r) r.classList.toggle('mrc-night', lit); }
      if (lamp) { scene.remove(lamp); lamp = null; }
      if (lit) { lamp = new THREE.PointLight(tone, 2.2, 3, 1.5); lamp.position.set(0, lift + box.h * .3, dz / 2 + .25); scene.add(lamp); }
    };
    build();
    if (!brandImg) brandWait.push(() => { if (!files().logo) build(); });
    const cmW = () => { const s = Math.max(10, Math.min(150, +S.size || 30)); return box.w >= box.h ? [s, Math.round(s * box.h / box.w)] : [Math.round(s * box.w / box.h), s]; };
    return { build, update: build, tick: () => {}, explode: () => {}, isResizing: () => false, dimsGroup: dims,
      fitSpan: () => .62, clampBox: () => ({ lx: box.w, lz: Math.max(.3, box.d * 2) }), targetY: () => .16 + box.h / 2, hero: { th: .42, ph: 1.42 },
      hotspots: [['logo', 'לוגו'], ['light', 'תאורה']], hotPts: () => ({ logo: new THREE.Vector3(0, .16 + box.h * .5, box.d / 2 + .02), light: new THREE.Vector3(box.w * .4, .16 + box.h * .9, 0) }), hotOffset: () => 0,
      dimLabels: () => { const [a, b] = cmW(); return [[new THREE.Vector3(0, .1, box.d / 2 + .04), `${a} ס״מ`], [new THREE.Vector3(-box.w / 2 - .08, .16 + box.h / 2, 0), `${b} ס״מ`]]; },
      snapLine: () => { const [a, b] = cmW(); return `שלט לוגו ${a}×${b} ס״מ · ${LIGHTS[pick(LIGHTS, S.light, 'none')]}`; } };
  }
};
