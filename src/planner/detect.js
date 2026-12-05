/* Reading a floor plan: OpenCV.js, loaded only when the user asks for detection.
   Everything here works in pixels of the planner's drawing image; sizes in metres are turned into pixels with mpp. */
const CV_URL = 'https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.10.0-release.1/dist/opencv.js';
let cvP = null;
export function loadCV() {
  return cvP || (cvP = new Promise((res, rej) => {
    /* the module is a thenable that resolves to itself, so awaiting it never ends: wait until its functions exist */
    const done = async () => { for (let i = 0; i < 1200; i++) { if (window.cv && window.cv.Mat) { const c = window.cv; try { c.then = undefined; } catch (e) {} return res(c); }   /* a thenable would make the promise wait on itself */ await new Promise(r => setTimeout(r, 50)); } cvP = null; rej(new Error('opencv init')); };
    if (window.cv) return done();
    const s = document.createElement('script'); s.src = CV_URL; s.async = true; s.onload = done; s.onerror = () => { cvP = null; rej(new Error('opencv')); }; document.head.appendChild(s);
  }));
}

/* the drawing as a grey Mat, at scale f of the drawing's pixels */
export function grayOf(cv, img, f) {
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * f)); c.height = Math.max(1, Math.round(img.naturalHeight * f));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
  const rgba = cv.imread(c), gray = new cv.Mat(); cv.cvtColor(rgba, gray, cv.COLOR_RGBA2GRAY); rgba.delete(); return gray;
}

/* ---------- 1. find every copy of a marked example: 4 turns × mirrored, by normalised correlation ---------- */
/* rect is in working pixels. Returns [{ s, cx, cy, k, flip }]: centre in working pixels, k quarter turns clockwise, flip = mirrored first */
export function matchAll(cv, gray, rect, floor = .5) {
  const inv = new cv.Mat(); cv.bitwise_not(gray, inv); const src = new cv.Mat(); cv.GaussianBlur(inv, src, new cv.Size(3, 3), 0); inv.delete();
  const r = new cv.Rect(Math.max(0, rect.x | 0), Math.max(0, rect.y | 0), 0, 0); r.width = Math.min(gray.cols - r.x, rect.w | 0); r.height = Math.min(gray.rows - r.y, rect.h | 0);
  const t0 = src.roi(r).clone(), hits = [];
  for (const flip of [false, true]) for (let k = 0; k < 4; k++) {
    const v = new cv.Mat(); if (flip) cv.flip(t0, v, 1); else t0.copyTo(v);
    if (k) cv.rotate(v, v, [0, cv.ROTATE_90_CLOCKWISE, cv.ROTATE_180, cv.ROTATE_90_COUNTERCLOCKWISE][k]);
    if (v.cols < src.cols && v.rows < src.rows) {
      const res = new cv.Mat(); cv.matchTemplate(src, v, res, cv.TM_CCOEFF_NORMED);
      const W = res.cols, H = res.rows, d = res.data32F;
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x, s = d[i];
        if (s < floor || s < d[i - 1] || s < d[i + 1] || s < d[i - W] || s < d[i + W]) continue;
        hits.push({ s, cx: x + v.cols / 2, cy: y + v.rows / 2, k, flip, w: v.cols, h: v.rows }); }
      res.delete();
    }
    v.delete();
  }
  t0.delete(); src.delete();
  hits.sort((a, b) => b.s - a.s); const keep = [];
  for (const h of hits) { const m = Math.min(h.w, h.h) * .6; if (keep.every(q => Math.abs(q.cx - h.cx) > m || Math.abs(q.cy - h.cy) > m)) keep.push(h); if (keep.length > 400) break; }
  return keep;
}

/* ---------- 2. cabinets drawn as a box with both diagonals (X) ---------- */
/* returns [{ cx, cy, w, d, rot }] in drawing pixels and metres */
export function findCabinets(cv, gray, f, mpp, skip = []) {
  const m = mpp / f, bin = new cv.Mat(); cv.threshold(gray, bin, 170, 255, cv.THRESH_BINARY_INV);
  const cs = new cv.MatVector(), hi = new cv.Mat(); cv.findContours(bin, cs, hi, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
  const g = gray.data, W = gray.cols, H = gray.rows, out = [];
  const dark = (x, y) => { let mn = 255; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const xx = Math.min(W - 1, Math.max(0, x + i)), yy = Math.min(H - 1, Math.max(0, y + j)); mn = Math.min(mn, g[yy * W + xx]); } return mn < 170; };
  const line = (x0, y0, x1, y1) => { let n = 0, k = 0; for (let t = 6; t <= 54; t++) { k++; if (dark(Math.round(x0 + (x1 - x0) * t / 60), Math.round(y0 + (y1 - y0) * t / 60))) n++; } return n / k; };
  for (let i = 0; i < cs.size(); i++) {
    const c = cs.get(i), b = cv.boundingRect(c); c.delete();
    const a = Math.min(b.width, b.height) * m, l = Math.max(b.width, b.height) * m;
    if (a < .3 || a > .75 || l < .5 || l > 2.6 || l / a < 1.5) continue;
    let fill = 0, cnt = 0; for (let y = b.y + 3; y < b.y + b.height - 3; y += 2) for (let x = b.x + 3; x < b.x + b.width - 3; x += 2) { cnt++; if (g[y * W + x] < 200) fill++; }
    if (!cnt || fill / cnt > .5) continue;                                       /* a filled box is a column, not a cabinet */
    if (line(b.x, b.y, b.x + b.width, b.y + b.height) < .35 || line(b.x + b.width, b.y, b.x, b.y + b.height) < .35) continue;
    /* inside, away from the edges and the two diagonals, a cabinet is blank; a table cell or a tag has writing */
    { let ink = 0, n = 0; const W2 = b.width, H2 = b.height;
      for (let y = b.y + 4; y < b.y + H2 - 4; y += 2) for (let x = b.x + 4; x < b.x + W2 - 4; x += 2) { const u = (x - b.x) / W2, v = (y - b.y) / H2, dd = Math.min(Math.abs(u - v), Math.abs(u + v - 1)) * Math.min(W2, H2);
        if (dd < 5) continue; n++; if (g[y * W + x] < 150) ink++; }
      if (n && ink / n > .04) continue; }
    const cx = (b.x + b.width / 2) / f, cy = (b.y + b.height / 2) / f;
    if (out.some(o => Math.hypot(o.cx - cx, o.cy - cy) < .15 / mpp) || skip.some(s => Math.abs(s.px - cx) < s.r && Math.abs(s.py - cy) < s.r)) continue;
    /* the back goes to the wall: of the two long sides, the one with more ink just outside it */
    const horiz = b.width >= b.height, side = s => { let n = 0, k = 0; const off = Math.max(3, Math.round(.08 / m));
      if (horiz) { const y = s < 0 ? b.y - off : b.y + b.height + off; for (let x = b.x; x < b.x + b.width; x += 2) { k++; if (y >= 0 && y < H && g[y * W + x] < 140) n++; } }
      else { const x = s < 0 ? b.x - off : b.x + b.width + off; for (let y = b.y; y < b.y + b.height; y += 2) { k++; if (x >= 0 && x < W && g[y * W + x] < 140) n++; } }
      return n / Math.max(1, k); };
    const back = side(-1) >= side(1) ? -1 : 1;                                   /* -1: top / left */
    const rot = horiz ? (back < 0 ? 0 : 180) : (back < 0 ? 270 : 90);
    out.push({ cx, cy, w: l, d: a, rot });
  }
  cs.delete(); hi.delete(); bin.delete();
  return out;
}

/* ---------- 3. partitions marked in red or blue ---------- */
/* rgba: a Mat of the drawing in colour at scale f. Returns [{ cx, cy, len, rot }] */
export function findColorBars(cv, rgba, f, mpp, rgb = null) {
  const m = mpp / f, W = rgba.cols, H = rgba.rows, d = rgba.data, mask = new cv.Mat(H, W, cv.CV_8UC1), md = mask.data;
  for (let i = 0, j = 0; i < md.length; i++, j += 4) { const r = d[j], g = d[j + 1], b = d[j + 2];
    md[i] = rgb ? (Math.abs(r - rgb[0]) + Math.abs(g - rgb[1]) + Math.abs(b - rgb[2]) < 110 ? 255 : 0)     /* the colour of the user's example */
      : (r > 170 && g < 110 && b < 110 && r - g > 90) || (b > 170 && r < 110 && g < 150 && b - r > 90) ? 255 : 0; }
  const k = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(5, 5)); cv.morphologyEx(mask, mask, cv.MORPH_CLOSE, k); k.delete();
  const cs = new cv.MatVector(), hi = new cv.Mat(); cv.findContours(mask, cs, hi, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE); const out = [];
  for (let i = 0; i < cs.size(); i++) {
    const c = cs.get(i), rr = cv.minAreaRect(c); c.delete();
    let { width: a, height: b } = rr.size, ang = rr.angle; if (a < b) { [a, b] = [b, a]; ang += 90; }
    const len = a * m, th = b * m; if (len < .4 || th > .25) continue;
    out.push({ cx: rr.center.x / f, cy: rr.center.y / f, len, rot: ((Math.round(ang / 90) * 90) % 180 + 180) % 180 });
  }
  cs.delete(); hi.delete(); mask.delete();
  return out;
}

/* ---------- 4. walls and the glass facade ---------- */
/* heavy: Mat of the heavy lines only (white on black), struct: Mat of grey structure fills, both at drawing scale.
   Returns { walls: [{o,h}], glass: [{o,h}] } in drawing pixels */
export function findWalls(cv, heavy, struct, mpp) {
  const px = m => Math.max(1, Math.round(m / mpp)), K = n => cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(n, n));
  const C = new cv.Mat(), k1 = K(px(.13)); cv.morphologyEx(heavy, C, cv.MORPH_CLOSE, k1); k1.delete();
  /* drop text, tags and symbols: small pieces that are not long */
  const lab = new cv.Mat(), st = new cv.Mat(), ce = new cv.Mat(), n = cv.connectedComponentsWithStats(C, lab, st, ce), all = cv.Mat.zeros(C.rows, C.cols, cv.CV_8UC1);
  const ok = new Uint8Array(n), S = st.data32S, L = lab.data32S, A = all.data;
  for (let i = 1; i < n; i++) { const w = S[i * 5 + 2], h = S[i * 5 + 3], a = S[i * 5 + 4], big = Math.max(w, h) * mpp, ar = Math.max(w, h) / Math.max(1, Math.min(w, h));
    ok[i] = !(big < 1.05 || (ar < 2.5 && a * mpp * mpp < .4) || (w * h > C.cols * C.rows * .25 && a / (w * h) < .015)); }   /* text, door leaves, the page frame */
  for (let i = 0; i < L.length; i++) if (ok[L[i]]) A[i] = 255;
  lab.delete(); st.delete(); ce.delete(); C.delete();
  /* the building's outline: everything closed with a 3 m brush, the largest shape filled */
  const B = new cv.Mat(), k2 = K(px(3)); cv.morphologyEx(all, B, cv.MORPH_CLOSE, k2); k2.delete();
  const cs = new cv.MatVector(), hi = new cv.Mat(); cv.findContours(B, cs, hi, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
  /* of the five largest shapes, the building is the one holding most of the structure (columns, core); the title block holds none */
  const big5 = [...Array(cs.size()).keys()].map(i => [i, cv.contourArea(cs.get(i))]).sort((p, q) => q[1] - p[1]).slice(0, 5);
  let bi = big5.length ? big5[0][0] : -1;
  if (struct && big5.length > 1) { let best = -1; for (const [i] of big5) { const t = cv.Mat.zeros(B.rows, B.cols, cv.CV_8UC1); cv.drawContours(t, cs, i, new cv.Scalar(255), -1); cv.bitwise_and(t, struct, t); const n = cv.countNonZero(t); t.delete(); if (n > best) { best = n; bi = i; } } }
  const foot = cv.Mat.zeros(B.rows, B.cols, cv.CV_8UC1); if (bi >= 0) cv.drawContours(foot, cs, bi, new cv.Scalar(255), -1);
  let footPoly = null; if (bi >= 0) { const p = new cv.Mat(); cv.approxPolyDP(cs.get(bi), p, 3, true); footPoly = []; for (let i = 0; i < p.rows; i++) footPoly.push([p.data32S[i * 2], p.data32S[i * 2 + 1]]); p.delete(); }
  cs.delete(); hi.delete(); B.delete();
  /* the facade: heavy lines within 75 cm of the outline */
  const er = new cv.Mat(), k3 = K(px(.75)); cv.erode(foot, er, k3); k3.delete(); const band = new cv.Mat(); cv.subtract(foot, er, band); er.delete();
  const glass = new cv.Mat(); cv.bitwise_and(all, band, glass);
  const nb = new cv.Mat(); cv.bitwise_not(band, nb); const walls = new cv.Mat(); cv.bitwise_and(all, nb, walls);
  if (struct) { const sIn = new cv.Mat(); cv.bitwise_and(struct, foot, sIn); const ng = new cv.Mat(); cv.bitwise_not(glass, ng); cv.bitwise_and(sIn, ng, sIn); cv.bitwise_or(walls, sIn, walls); sIn.delete(); ng.delete(); }
  cv.bitwise_and(walls, foot, walls);
  band.delete(); nb.delete(); foot.delete(); all.delete();
  const polys = M => { const cc = new cv.MatVector(), hh = new cv.Mat(); cv.findContours(M, cc, hh, cv.RETR_CCOMP, cv.CHAIN_APPROX_SIMPLE); const out = [], H = hh.data32S, ap = c => { const p = new cv.Mat(); cv.approxPolyDP(c, p, 1.5, true); const r = []; for (let i = 0; i < p.rows; i++) r.push([p.data32S[i * 2], p.data32S[i * 2 + 1]]); p.delete(); return r; };
    const minA = .02 / (mpp * mpp);
    for (let i = 0; i < cc.size(); i++) { if (H[i * 4 + 3] !== -1) continue; const c = cc.get(i); if (cv.contourArea(c) < minA) { c.delete(); continue; }
      const holes = []; let j = H[i * 4 + 2]; while (j !== -1) { const hc = cc.get(j); if (cv.contourArea(hc) > minA / 3) holes.push(ap(hc)); hc.delete(); j = H[j * 4]; }
      out.push({ o: ap(c), h: holes }); c.delete(); }
    cc.delete(); hh.delete(); return out; };
  const res = { walls: polys(walls), glass: polys(glass), foot: footPoly }; walls.delete(); glass.delete();
  return res;
}

/* the PDF's own drawing instructions, read directly: (a) heavy black lines, (b) grey structure fills, each drawn white on black
   at the planner's scale s. Reading the instructions (not a rendering) keeps each line's real width, which a rendering loses below one pixel. */
export async function pdfLayers(pdfjs, bytes, s) {
  const doc = await pdfjs.getDocument({ data: bytes.slice(0) }).promise, page = await doc.getPage(1), vp = page.getViewport({ scale: s }), ol = await page.getOperatorList(), O = pdfjs.OPS;
  const mk = () => { const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height); const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'square'; return [c, g]; };
  const [hc, hg] = mk(), [sc, sg] = mk();
  const mul = (m, t) => [m[0] * t[0] + m[2] * t[1], m[1] * t[0] + m[3] * t[1], m[0] * t[2] + m[2] * t[3], m[1] * t[2] + m[3] * t[3], m[0] * t[4] + m[2] * t[5] + m[4], m[1] * t[4] + m[3] * t[5] + m[5]];
  const col = a => { if (typeof a[0] === 'string') { const v = parseInt(a[0].slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; } const k = Math.max(a[0], a[1], a[2]) <= 1 ? 255 : 1; return [a[0] * k, a[1] * k, a[2] * k]; };
  let m = vp.transform.slice(), lw = 1, stc = [0, 0, 0], flc = [0, 0, 0], path = [];
  const st = [];
  const P = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const black = c => c[0] < 60 && c[1] < 60 && c[2] < 60, grey = c => c[0] > 150 && c[0] < 215 && Math.abs(c[0] - c[1]) < 12 && Math.abs(c[1] - c[2]) < 12;
  const trace = g => { g.beginPath(); path.forEach(sp => { sp.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); if (sp.closed) g.closePath(); }); };
  const strokeIt = () => { const sc2 = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])), wpt = lw * sc2 / s; if (wpt >= .65 && black(stc)) { hg.lineWidth = Math.max(1.5, lw * sc2); trace(hg); hg.stroke(); } };
  const fillIt = () => { if (grey(flc)) { trace(sg); sg.fill('evenodd'); } };
  const fn = ol.fnArray, args = ol.argsArray;
  for (let i = 0; i < fn.length; i++) {
    const f = fn[i], a = args[i];
    switch (f) {
      case O.save: st.push([m, lw, stc, flc]); break;
      case O.restore: if (st.length) [m, lw, stc, flc] = st.pop(); break;
      case O.transform: m = mul(m, a); break;
      case O.paintFormXObjectBegin: st.push([m, lw, stc, flc]); if (a && a[0]) m = mul(m, a[0]); break;
      case O.paintFormXObjectEnd: if (st.length) [m, lw, stc, flc] = st.pop(); break;
      case O.setLineWidth: lw = a[0]; break;
      case O.setStrokeRGBColor: stc = col(a); break;
      case O.setFillRGBColor: flc = col(a); break;
      case O.setStrokeGray: stc = [a[0] * 255, a[0] * 255, a[0] * 255]; break;
      case O.setFillGray: flc = [a[0] * 255, a[0] * 255, a[0] * 255]; break;
      case O.constructPath: {
        const ops = a[0], co = a[1]; let j = 0, cur = null;
        for (const op of ops) {
          if (op === O.moveTo) { cur = [P(co[j], co[j + 1])]; path.push(cur); j += 2; }
          else if (op === O.lineTo) { (cur || (path.push(cur = []), cur)).push(P(co[j], co[j + 1])); j += 2; }
          else if (op === O.curveTo) { cur && cur.push(P(co[j + 4], co[j + 5])); j += 6; }
          else if (op === O.curveTo2 || op === O.curveTo3) { cur && cur.push(P(co[j + 2], co[j + 3])); j += 4; }
          else if (op === O.closePath) { if (cur) cur.closed = true; }
          else if (op === O.rectangle) { const x = co[j], y = co[j + 1], w = co[j + 2], h = co[j + 3]; cur = [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)]; cur.closed = true; path.push(cur); j += 4; }
        }
        break;
      }
      case O.stroke: case O.closeStroke: if (f === O.closeStroke) path.forEach(sp => { sp.closed = true; }); strokeIt(); path = []; break;
      case O.fill: case O.eoFill: fillIt(); path = []; break;
      case O.fillStroke: case O.eoFillStroke: case O.closeFillStroke: case O.closeEOFillStroke: fillIt(); strokeIt(); path = []; break;
      case O.endPath: path = []; break;
    }
  }
  return { heavy: hc, struct: sc };
}

/* rectangles drawn in the PDF (as rectangles or closed four-line paths), as [width, height] in points */
export async function pdfRects(pdfjs, bytes) {
  const doc = await pdfjs.getDocument({ data: bytes.slice(0) }).promise, page = await doc.getPage(1), ol = await page.getOperatorList(), O = pdfjs.OPS, out = [];
  const mul = (m, t) => [m[0] * t[0] + m[2] * t[1], m[1] * t[0] + m[3] * t[1], m[0] * t[2] + m[2] * t[3], m[1] * t[2] + m[3] * t[3], m[0] * t[4] + m[2] * t[5] + m[4], m[1] * t[4] + m[3] * t[5] + m[5]];
  let m = [1, 0, 0, 1, 0, 0]; const st = [];
  const P = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  for (let i = 0; i < ol.fnArray.length; i++) {
    const f = ol.fnArray[i], a = ol.argsArray[i];
    if (f === O.save) st.push(m); else if (f === O.restore) { if (st.length) m = st.pop(); }
    else if (f === O.transform) m = mul(m, a);
    else if (f === O.paintFormXObjectBegin) { st.push(m); if (a && a[0]) m = mul(m, a[0]); } else if (f === O.paintFormXObjectEnd) { if (st.length) m = st.pop(); }
    else if (f === O.constructPath) {
      const ops = a[0], co = a[1]; let j = 0, pts = [], lines = 0, other = 0;
      for (const op of ops) {
        if (op === O.rectangle) { const p0 = P(co[j], co[j + 1]), p1 = P(co[j] + co[j + 2], co[j + 1]), p2 = P(co[j], co[j + 1] + co[j + 3]); out.push([Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), Math.hypot(p2[0] - p0[0], p2[1] - p0[1])]); j += 4; }
        else if (op === O.moveTo) { pts = [P(co[j], co[j + 1])]; j += 2; }
        else if (op === O.lineTo) { pts.push(P(co[j], co[j + 1])); lines++; j += 2; }
        else if (op === O.curveTo) { other++; j += 6; } else if (op === O.curveTo2 || op === O.curveTo3) { other++; j += 4; }
      }
      if (!other && (lines === 4 || lines === 3) && pts.length >= 4) { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); out.push([Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]); }
    }
  }
  return out;
}
/* which drawing scale makes the most rectangles come out at a standard desk size (120–200 × 60–90 cm) */
export function scaleFromDesks(rects) {
  const K = .0254 / 72, W = [120, 140, 150, 160, 180, 200], Dp = [60, 70, 75, 80, 90], near = (v, arr) => arr.some(x => Math.abs(v - x) <= 2.5);
  const score = [20, 25, 50, 75, 100, 200].map(r => ({ r, n: rects.filter(([a, b]) => { const p = Math.max(a, b) * K * r * 100, q = Math.min(a, b) * K * r * 100; return near(p, W) && near(q, Dp); }).length })).sort((x, y) => y.n - x.n);
  return score[0].n >= 5 && score[0].n >= 2 * (score[1].n || 0) ? score[0].r : 0;
}
/* the strong colours used in the drawing, most used first: [{ rgb:[r,g,b], n }] */
export function drawingColors(img) {
  const c = document.createElement('canvas'), k = Math.min(1, 1600 / img.naturalWidth); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height).data, bins = {};
  for (let i = 0; i < d.length; i += 4) { const r = d[i], gg = d[i + 1], b = d[i + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b); if (mx - mn < 80) continue;
    let h = mx === r ? ((gg - b) / (mx - mn)) % 6 : mx === gg ? (b - r) / (mx - mn) + 2 : (r - gg) / (mx - mn) + 4; h = Math.round(((h * 60) + 360) % 360 / 30) % 12;
    const o = bins[h] || (bins[h] = { n: 0, r: 0, g: 0, b: 0 }); o.n++; o.r += r; o.g += gg; o.b += b; }
  const total = c.width * c.height;
  return Object.values(bins).filter(o => o.n > total * .00015).sort((a, b) => b.n - a.n).slice(0, 5).map(o => ({ rgb: [o.r / o.n | 0, o.g / o.n | 0, o.b / o.n | 0], n: o.n }));
}

/* ---------- 5. desks and meeting tables: closed rectangles of a standard size, with the chairs placed by the owner's rules ---------- */
/* gray at scale f (drawing px * f), mpp: metres per drawing px. Returns [{ kind:'desk'|'meeting', cx, cy (drawing px), L, S (m), ux, uy (long axis), sit: +1|-1|0, guests }] */
export function findTables(cv, gray, f, mpp) {
  const m = mpp / f, bin = new cv.Mat(); cv.threshold(gray, bin, 200, 255, cv.THRESH_BINARY_INV);
  const cs = new cv.MatVector(), hi = new cv.Mat(); cv.findContours(bin, cs, hi, cv.RETR_CCOMP, cv.CHAIN_APPROX_SIMPLE);
  const W = [120, 140, 150, 160, 180, 200], Dp = [60, 70, 75, 80, 90], near = (v, a, t = 4) => a.some(x => Math.abs(v - x) <= t), out = [];
  for (let i = 0; i < cs.size(); i++) {
    const c = cs.get(i), a = cv.contourArea(c); if (a < 150) { c.delete(); continue; }
    const r = cv.minAreaRect(c); c.delete();
    let w = r.size.width, h = r.size.height, ang = r.angle * Math.PI / 180; if (h > w) { [w, h] = [h, w]; ang += Math.PI / 2; }
    const fill = a / (w * h + 1e-6), L = w * m * 100, S = h * m * 100; if (fill < .88) continue;
    let kind = null; if (near(L, W) && near(S, Dp)) kind = 'desk'; else if (L >= 220 && L <= 620 && S >= 90 && S <= 160) kind = 'meeting';
    if (!kind) continue;
    const cx = r.center.x / f, cy = r.center.y / f;
    if (out.some(o => Math.hypot(o.cx - cx, o.cy - cy) * mpp < .12)) continue;
    out.push({ kind, cx, cy, L: L / 100, S: S / 100, ux: Math.cos(ang), uy: Math.sin(ang) });
  }
  cs.delete(); hi.delete(); bin.delete();
  /* which long side has a chair: ink in a 60 cm strip beyond each long edge, skipping strips that run into another table */
  const g = gray.data, Wd = gray.cols, Hd = gray.rows;
  const ink = (t, s) => { const nx = -t.uy * s, ny = t.ux * s, d0 = (t.S / 2 + .08) / mpp, d1 = (t.S / 2 + .62) / mpp, hl = t.L * .4 / mpp; let n = 0, k = 0;
    for (let a = -hl; a <= hl; a += 2 / f) for (let d = d0; d <= d1; d += 2 / f) { const x = Math.round((t.cx + t.ux * a + nx * d) * f), y = Math.round((t.cy + t.uy * a + ny * d) * f); k++; if (x >= 0 && y >= 0 && x < Wd && y < Hd && g[y * Wd + x] < 170) n++; }
    return n / Math.max(1, k); };
  const blocked = (t, s) => out.some(o => o !== t && Math.hypot(o.cx - (t.cx - t.uy * s * (t.S / 2 + .35) / mpp), o.cy - (t.cy + t.ux * s * (t.S / 2 + .35) / mpp)) * mpp < Math.max(o.S, .5));
  out.forEach(t => { if (t.kind !== 'desk') return; const a = blocked(t, 1) ? 0 : ink(t, 1), b = blocked(t, -1) ? 0 : ink(t, -1);
    t.sit = a >= b ? 1 : -1; const other = t.sit > 0 ? b : a; t.guests = other > .04 && Math.max(a, b) > .04 ? 2 : 0; });
  return out;
}
