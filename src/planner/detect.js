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
  /* a thin coloured line is drawn half-faded over the white paper: compare the direction of its "ink" (what it takes away from white), not the exact colour */
  const ir = rgb ? 255 - rgb[0] : 0, ig = rgb ? 255 - rgb[1] : 0, ib = rgb ? 255 - rgb[2] : 0, il = Math.hypot(ir, ig, ib) || 1;
  for (let i = 0, j = 0; i < md.length; i++, j += 4) { const r = d[j], g = d[j + 1], b = d[j + 2];
    const pr = 255 - r, pg = 255 - g, pb = 255 - b, pl = Math.hypot(pr, pg, pb);
    md[i] = rgb ? (pl > 55 && Math.max(pr, pg, pb) - Math.min(pr, pg, pb) > 35 && (pr * ir + pg * ig + pb * ib) / (pl * il) > .965 ? 255 : 0)
      : (r > 170 && g < 110 && b < 110 && r - g > 90) || (b > 170 && r < 110 && g < 150 && b - r > 90) ? 255 : 0; }
  const k = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(5, 5)); cv.morphologyEx(mask, mask, cv.MORPH_CLOSE, k); k.delete();
  const out = [];
  const scan = (src, only) => { const cs = new cv.MatVector(), hi = new cv.Mat(); cv.findContours(src, cs, hi, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
    for (let i = 0; i < cs.size(); i++) {
      const c = cs.get(i), rr = cv.minAreaRect(c); c.delete();
      let { width: a, height: b } = rr.size, ang = rr.angle; if (a < b) { [a, b] = [b, a]; ang += 90; }
      const len = a * m, th = b * m; if (len < .4 || th > .25) continue;
      const o = { cx: rr.center.x / f, cy: rr.center.y / f, len, rot: ((Math.round(ang / 90) * 90) % 180 + 180) % 180 };
      if (only !== undefined && o.rot !== only) continue;
      /* the same bar found twice (whole, and as a leg of a frame): keep one */
      const hl = len / 2 / mpp, hz = o.rot === 0;
      if (out.some(q => q.rot === o.rot && Math.abs(hz ? q.cy - o.cy : q.cx - o.cx) * mpp < .12 && Math.abs(hz ? q.cx - o.cx : q.cy - o.cy) < hl + q.len / 2 / mpp - .2 / mpp)) continue;
      out.push(o); }
    cs.delete(); hi.delete(); };
  scan(mask);
  /* a partition drawn as one outline that turns corners (an L, a U, a frame round a group of desks) is one shape, too thick to be a bar:
     take its straight legs apart, the horizontal ones and the vertical ones separately */
  const n = Math.max(3, Math.round(.4 / m));
  [[n, 1, 0], [1, n, 90]].forEach(([kw, kh, rot]) => { const kk = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(kw, kh)), t = new cv.Mat(); cv.morphologyEx(mask, t, cv.MORPH_OPEN, kk); kk.delete(); scan(t, rot); t.delete(); });
  mask.delete();
  /* a black line crossing a coloured bar cuts it in two: pieces on one line with a gap under 20 cm are one bar */
  for (let again = true; again;) { again = false;
    outer: for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) { const a = out[i], b = out[j]; if (a.rot !== b.rot) continue; const hz = a.rot === 0;
      if (Math.abs(hz ? a.cy - b.cy : a.cx - b.cx) * mpp > .08) continue;
      const a0 = (hz ? a.cx : a.cy) - a.len / 2 / mpp, a1 = a0 + a.len / mpp, b0 = (hz ? b.cx : b.cy) - b.len / 2 / mpp, b1 = b0 + b.len / mpp;
      if (Math.max(a0, b0) - Math.min(a1, b1) > .2 / mpp) continue;
      const lo = Math.min(a0, b0), hi2 = Math.max(a1, b1), c = (lo + hi2) / 2, o = (hz ? a.cy + b.cy : a.cx + b.cx) / 2;
      out[i] = { cx: hz ? c : o, cy: hz ? o : c, len: (hi2 - lo) * mpp, rot: a.rot }; out.splice(j, 1); again = true; break outer; } }
  return out;
}

/* ---------- 4. walls and the glass facade ---------- */
/* heavy: Mat of the heavy lines only (white on black), struct: Mat of grey structure fills, both at drawing scale.
   Returns { walls: [{o,h}], glass: [{o,h}] } in drawing pixels */
export function findWalls(cv, heavy, struct, mpp, ink = null, doors = null, furn = null) {
  /* grey strokes packed into a solid band are a wall's fill: closed over their gaps, then anything thinner than 8 cm (a lone grey line, a dashed swing) is dropped */
  if (ink && struct) { const p0 = m => Math.max(1, Math.round(m / mpp)), k1 = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(p0(.06), p0(.06))), k2 = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(p0(.08), p0(.08))), t = new cv.Mat();
    cv.morphologyEx(ink, t, cv.MORPH_CLOSE, k1); cv.morphologyEx(t, t, cv.MORPH_OPEN, k2); cv.bitwise_or(struct, t, struct); t.delete(); k1.delete(); k2.delete(); }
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
  /* a sheet can hold several floors: every large shape with a good share of the structure is kept */
  const big = [...Array(cs.size()).keys()].map(i => [i, cv.contourArea(cs.get(i))]).sort((p, q) => q[1] - p[1]).slice(0, 8);
  let pick = big.length ? [big[0][0]] : [];
  if (struct && big.length > 1) { const sc = big.map(([i, a]) => { const t = cv.Mat.zeros(B.rows, B.cols, cv.CV_8UC1); cv.drawContours(t, cs, i, new cv.Scalar(255), -1); cv.bitwise_and(t, struct, t); const n = cv.countNonZero(t); t.delete(); return { i, a, n }; });
    const best = sc.reduce((x, y) => y.n > x.n ? y : x); pick = sc.filter(o => o.n >= best.n * .3 && o.a >= best.a * .15).map(o => o.i); }
  const foot = cv.Mat.zeros(B.rows, B.cols, cv.CV_8UC1); pick.forEach(i => cv.drawContours(foot, cs, i, new cv.Scalar(255), -1));
  const feet = pick.map(i => { const p = new cv.Mat(); cv.approxPolyDP(cs.get(i), p, 3, true); const r = []; for (let k = 0; k < p.rows; k++) r.push([p.data32S[k * 2], p.data32S[k * 2 + 1]]); p.delete(); return r; });
  const footPoly = feet[0] || null;
  cs.delete(); hi.delete(); B.delete();
  /* the facade: heavy lines within 75 cm of the outline */
  const er = new cv.Mat(), k3 = K(px(.75)); cv.erode(foot, er, k3); k3.delete(); const band = new cv.Mat(); cv.subtract(foot, er, band); er.delete();
  const glass = new cv.Mat(); cv.bitwise_and(all, band, glass);
  const nb = new cv.Mat(); cv.bitwise_not(band, nb); const walls = new cv.Mat(); cv.bitwise_and(all, nb, walls);
  /* inside the building a wall is a long straight run; furniture, chairs and marks are short. Of the heavy lines only straight runs of 2.2 m and more are kept
     (no desk is that long), together with the short pieces right beside a door, which are its jambs. What stands on a piece of furniture already found is taken off.
     Owner's rule: outer walls and the walls doors stand in, and nothing inside the rooms */
  { const n = px(2.2), kh = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(n, 1)), kv = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(1, n)), a = new cv.Mat(), b = new cv.Mat();
    cv.morphologyEx(walls, a, cv.MORPH_OPEN, kh); cv.morphologyEx(walls, b, cv.MORPH_OPEN, kv); cv.bitwise_or(a, b, a); kh.delete(); kv.delete(); b.delete();
    if (doors && doors.length) { const dm = cv.Mat.zeros(walls.rows, walls.cols, cv.CV_8UC1); doors.forEach(d => cv.circle(dm, new cv.Point(Math.round(d[0]), Math.round(d[1])), Math.round(d[2] * .85 + .2 / mpp), new cv.Scalar(255), -1)); cv.bitwise_and(dm, walls, dm);
      /* beside a door only straight pieces count (40 cm and more): a round table or a chair standing by the door is curved and falls away */
      { const m = px(.4), jh = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(m, 1)), jv = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(1, m)), u = new cv.Mat(), v = new cv.Mat(); cv.morphologyEx(dm, u, cv.MORPH_OPEN, jh); cv.morphologyEx(dm, v, cv.MORPH_OPEN, jv); cv.bitwise_or(u, v, dm); u.delete(); v.delete(); jh.delete(); jv.delete(); }
      cv.bitwise_or(a, dm, a); dm.delete(); }
    if (furn && furn.length) { const g = Math.round(.03 / mpp); furn.forEach(([x0, y0, x1, y1]) => cv.rectangle(a, new cv.Point(Math.round(x0) - g, Math.round(y0) - g), new cv.Point(Math.round(x1) + g, Math.round(y1) + g), new cv.Scalar(0), -1)); }
    /* a wall has body: a single thin line that long is a dimension line, an axis or a table's ruling. Anything under about 5 cm thick is dropped */
    { const tk = Math.max(3, px(.05)), ko = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(tk, tk)); cv.morphologyEx(a, a, cv.MORPH_OPEN, ko); ko.delete(); }
    a.copyTo(walls); a.delete(); }
  if (struct) { const sIn = new cv.Mat(); cv.bitwise_and(struct, foot, sIn); const ng = new cv.Mat(); cv.bitwise_not(glass, ng); cv.bitwise_and(sIn, ng, sIn);
    /* a drawing whose walls are filled in (grey or hatched) says itself what is a wall: the fills alone are taken, and the heavy lines (furniture, chairs, item tags) are not.
       Only a drawing with hardly any fill falls back on its heavy lines */
    /* a wall's fill is long; a filled chair, a plant or a small mark is not. Filled pieces under 1.2 m are dropped, and so is whatever lies on a piece of furniture already found */
    { if (furn && furn.length) furn.forEach(([x0, y0, x1, y1]) => cv.rectangle(sIn, new cv.Point(Math.round(x0), Math.round(y0)), new cv.Point(Math.round(x1), Math.round(y1)), new cv.Scalar(0), -1));
      const lb = new cv.Mat(), s2 = new cv.Mat(), c2 = new cv.Mat(), nn = cv.connectedComponentsWithStats(sIn, lb, s2, c2), keep = new Uint8Array(nn), S2 = s2.data32S, L2 = lb.data32S, dd = sIn.data;
      for (let i = 1; i < nn; i++) keep[i] = Math.max(S2[i * 5 + 2], S2[i * 5 + 3]) * mpp >= 1.2 ? 1 : 0;
      for (let i = 0; i < L2.length; i++) if (dd[i] && !keep[L2[i]]) dd[i] = 0;
      lb.delete(); s2.delete(); c2.delete(); }
    let byFill = false;
    if (doors && doors.length >= 3) { const sd = sIn.data, W = sIn.cols, Hh = sIn.rows; let hit = 0;
      for (const d of doors) { const rr = Math.round(d[2] * .8 + .25 / mpp), cx = Math.round(d[0]), cy = Math.round(d[1]); let ok = false;
        for (let y = Math.max(0, cy - rr); y <= Math.min(Hh - 1, cy + rr) && !ok; y += 2) for (let x = Math.max(0, cx - rr); x <= Math.min(W - 1, cx + rr); x += 2) if (sd[y * W + x]) { ok = true; break; }
        if (ok) hit++; }
      byFill = hit >= doors.length * .7; }                       /* the filled walls account for the doors: they are the walls */
    if (byFill) sIn.copyTo(walls); else cv.bitwise_or(walls, sIn, walls);
    sIn.delete(); ng.delete(); }
  cv.bitwise_and(walls, foot, walls);
  band.delete(); nb.delete(); foot.delete(); all.delete();
  const polys = M => { const cc = new cv.MatVector(), hh = new cv.Mat(); cv.findContours(M, cc, hh, cv.RETR_CCOMP, cv.CHAIN_APPROX_SIMPLE); const out = [], H = hh.data32S, ap = c => { const p = new cv.Mat(); cv.approxPolyDP(c, p, 1.5, true); const r = []; for (let i = 0; i < p.rows; i++) r.push([p.data32S[i * 2], p.data32S[i * 2 + 1]]); p.delete(); return r; };
    const minA = .02 / (mpp * mpp);
    for (let i = 0; i < cc.size(); i++) { if (H[i * 4 + 3] !== -1) continue; const c = cc.get(i); if (cv.contourArea(c) < minA) { c.delete(); continue; }
      const holes = []; let j = H[i * 4 + 2]; while (j !== -1) { const hc = cc.get(j); if (cv.contourArea(hc) > minA / 3) holes.push(ap(hc)); hc.delete(); j = H[j * 4]; }
      out.push({ o: ap(c), h: holes }); c.delete(); }
    cc.delete(); hh.delete(); return out; };
  const res = { walls: polys(walls), glass: polys(glass), foot: footPoly, feet }; walls.delete(); glass.delete();
  return res;
}

/* the PDF's own drawing instructions, read directly: (a) heavy black lines, (b) grey structure fills, each drawn white on black
   at the planner's scale s. Reading the instructions (not a rendering) keeps each line's real width, which a rendering loses below one pixel. */
/* ---------- how the drawing program wrote the PDF (v1.92.0, from the drawing-conventions study of 20 Dec 2026) ----------
   AutoCAD and ArchiCAD can write their layers into the PDF (optional content); a layer may be switched off there, and then nothing drawn on it is seen on the sheet.
   ocTrack follows the marked-content brackets of the page: .hid() says whether what is painted now is on a switched-off layer, .name() the name of its layer */
export async function ocTrack(pdfjs, doc) {
  let occ = null; try { occ = await doc.getOptionalContentConfig(); } catch (e) {}
  const O = pdfjs.OPS, stack = [];
  return {
    op(f, a) {
      if (f === O.beginMarkedContentProps) { let o = null;
        if (a && a[0] === 'OC' && a[1]) { let hid = 0, name = ''; try { hid = occ && !occ.isVisible(a[1]) ? 1 : 0; const g = occ && a[1].type === 'OCG' ? occ.getGroup(a[1].id) : null; name = g && g.name ? String(g.name) : ''; } catch (e) {} o = { hid, name }; }
        stack.push(o); return true; }
      if (f === O.beginMarkedContent) { stack.push(null); return true; }
      if (f === O.endMarkedContent) { stack.pop(); return true; }
      return false; },
    hid() { return stack.some(o => o && o.hid); },
    name() { for (let i = stack.length - 1; i >= 0; i--) if (stack[i] && stack[i].name) return stack[i].name; return ''; }
  };
}
/* a dash pattern that really leaves gaps ([] and [5 0] draw a whole line) */
export function dashOn(arr) { if (!arr || !arr.length) return false; const v = Array.from(arr).map(Number); if (v.some(x => !(x >= 0)) || !v.some(x => x > 0)) return false; return v.length % 2 ? true : v.some((x, i) => i % 2 && x > 0); }
/* What a layer's name says, when it says clearly that the layer does not hold furniture. Names follow the AIA / NCS layer list (A-CLNG, E-LITE, S-COLS, A-FLOR-STRS, A-ANNO-DIMS)
   or are plain words, English or Hebrew. A name that speaks of furniture (FURN, DESK, ריהוט) or says nothing we know returns '' */
const LY_FURN = /FURN|DESK|TABLE|CHAIR|SEAT|CASEW|CSWK|WDWK|WKSF|PNLS|STOR|FILE|EQPM|EQUIP|FF&?E|ריהוט|רהיט|שולחן|שולחנ|כסא|כיסא|ארון|ארונ|נגרות|מחיצ|עמדו?ת/i;
const LY_OFF = [[/^(CLNG|CEIL|CEILING|RCP)$/, 'תקרה'], [/^(LITE|LIGHT|LIGHTING|LTG|POWR|POWER|ELEC|ELECTRICAL)$/, 'חשמל ותאורה'], [/^(HVAC|DUCT|DUCTS|MECH|RDFF|SDFF)$/, 'מיזוג אוויר'],
  [/^(PLUM|PLUMBING|SANR|SANITARY|PFIX|DRAIN)$/, 'אינסטלציה'], [/^(COLS|COLUMN|COLUMNS|STRU|STRUCT|STRUCTURE|BEAM|BEAMS|FNDN)$/, 'שלד'], [/^(STRS|STAIR|STAIRS|RISR|EVTR|ELEVATOR|LIFT)$/, 'מדרגות ומעליות'],
  [/^(DIMS|DIM|DIMENSION|DIMENSIONS|ANNO|TTLB|TITLE|TITLEBLOCK|LEGN|LEGEND|GRID|NPLT|DEFPOINTS|VIEWPORT|VPORT)$/, 'סימונים ומידות'], [/^(SPKL|SPRN|SPRINKLER|SPRINKLERS|FIRE)$/, 'כיבוי אש'], [/^(DEMO|DEMOLITION)$/, 'הריסה'], [/^(OVHD|OVERHEAD|ABOVE)$/, 'מה שמעל'],
  [/^(PATT|TILE|TILES|TILING|PAVING|CARPET|FLOORING)$/, 'ריצוף וחיפוי'], [/^(DOOR|DOORS|WINDOW|WINDOWS)$/, 'דלתות וחלונות']];   /* v1.94.0 */
const LY_OFF_HE = [[/תקר/, 'תקרה'], [/חשמל|תאור|גופי/, 'חשמל ותאורה'], [/מיזוג|מיזו"א|תעלות/, 'מיזוג אוויר'], [/אינסטלצי|ניקוז|ביוב|סניטר/, 'אינסטלציה'], [/קונסטרוקצי|עמודים|קורות|שלד/, 'שלד'], [/מדרגות|מעלית/, 'מדרגות ומעליות'], [/מידות|מידה|צירים|כותרת|מקרא|טקסט|כיתוב/, 'סימונים ומידות'], [/ספרינקלר|כיבוי/, 'כיבוי אש'], [/הריס/, 'הריסה'],
  [/ריצוף|חיפוי|אריח/, 'ריצוף וחיפוי'], [/חלון|חלונות|דלת|דלתות/, 'דלתות וחלונות']];   /* v1.94.0: Hebrew layer names as they stand in a real plan from an Israeli office */
export function layerKind(name) {
  const s = String(name || '').trim(); if (!s || LY_FURN.test(s)) return '';
  for (const tok of s.toUpperCase().split(/[^A-Z0-9]+/)) { if (!tok) continue; for (const [re, k] of LY_OFF) if (re.test(tok)) return k; }
  for (const [re, k] of LY_OFF_HE) if (re.test(s)) return k;
  return '';
}

export async function pdfLayers(pdfjs, bytes, s) {
  const doc = await pdfjs.getDocument({ data: bytes.slice(0) }).promise, page = await doc.getPage(1), vp = page.getViewport({ scale: s }), ol = await page.getOperatorList(), O = pdfjs.OPS;
  const mk = () => { const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height); const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'square'; return [c, g]; };
  const [hc, hg] = mk(), [sc, sg] = mk(), [gc, gg] = mk();
  const mul = (m, t) => [m[0] * t[0] + m[2] * t[1], m[1] * t[0] + m[3] * t[1], m[0] * t[2] + m[2] * t[3], m[1] * t[2] + m[3] * t[3], m[0] * t[4] + m[2] * t[5] + m[4], m[1] * t[4] + m[3] * t[5] + m[5]];
  const col = a => { if (typeof a[0] === 'string') { const v = parseInt(a[0].slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; } const k = Math.max(a[0], a[1], a[2]) <= 1 ? 255 : 1; return [a[0] * k, a[1] * k, a[2] * k]; };
  let m = vp.transform.slice(), lw = 1, stc = [0, 0, 0], flc = [0, 0, 0], path = [];
  const st = [];
  const P = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const black = c => c[0] < 60 && c[1] < 60 && c[2] < 60, grey = c => c[0] > 140 && c[0] < 200 && Math.abs(c[0] - c[1]) < 12 && Math.abs(c[1] - c[2]) < 12,   /* a wall's fill; a paler grey (200 and up) is the tint of furniture */
    greyInk = c => c[0] >= 60 && c[0] < 200 && Math.abs(c[0] - c[1]) < 12 && Math.abs(c[1] - c[2]) < 12;   /* a wall filled by thousands of grey strokes laid side by side */
  const trace = g => { g.beginPath(); path.forEach(sp => { sp.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); if (sp.closed) g.closePath(); }); };
  const strokeIt = () => { const sc2 = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])), wpt = lw * sc2 / s; if (wpt >= .65 && black(stc)) { hg.lineWidth = Math.max(1.5, lw * sc2); trace(hg); hg.stroke(); } else if (wpt >= .4 && greyInk(stc)) { gg.lineWidth = Math.max(2, lw * sc2); trace(gg); gg.stroke(); } };
  const fillIt = () => { if (grey(flc)) { trace(sg); sg.fill('evenodd'); } else if (black(flc)) { trace(hg); hg.fill('evenodd'); } };   /* a wall poured in solid black is as heavy as a heavy line */
  const fn = ol.fnArray, args = ol.argsArray, oc = await ocTrack(pdfjs, doc);   /* what stands on a layer switched off in the PDF is not on the sheet (v1.92.0) */
  for (let i = 0; i < fn.length; i++) {
    const f = fn[i], a = args[i];
    if (oc.op(f, a)) continue;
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
      case O.stroke: case O.closeStroke: if (f === O.closeStroke) path.forEach(sp => { sp.closed = true; }); if (!oc.hid()) strokeIt(); path = []; break;
      case O.fill: case O.eoFill: if (!oc.hid()) fillIt(); path = []; break;
      case O.fillStroke: case O.eoFillStroke: case O.closeFillStroke: case O.closeEOFillStroke: if (!oc.hid()) { fillIt(); strokeIt(); } path = []; break;
      case O.endPath: path = []; break;
    }
  }
  return { heavy: hc, struct: sc, ink: gc };
}

/* rectangles drawn in the PDF (as rectangles or closed four-line paths), as [width, height] in points */
export async function pdfRects(pdfjs, bytes) {
  const doc = await pdfjs.getDocument({ data: bytes.slice(0) }).promise, page = await doc.getPage(1), ol = await page.getOperatorList(), O = pdfjs.OPS, out = [];
  const mul = (m, t) => [m[0] * t[0] + m[2] * t[1], m[1] * t[0] + m[3] * t[1], m[0] * t[2] + m[2] * t[3], m[1] * t[2] + m[3] * t[3], m[0] * t[4] + m[2] * t[5] + m[4], m[1] * t[4] + m[3] * t[5] + m[5]];
  let m = [1, 0, 0, 1, 0, 0], pend = 0; const st = [], oc = await ocTrack(pdfjs, doc);
  const P = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  for (let i = 0; i < ol.fnArray.length; i++) {
    const f = ol.fnArray[i], a = ol.argsArray[i];
    if (oc.op(f, a)) continue;
    /* a path that is never painted (a clipping box) or that stands on a switched-off layer is not on the sheet (v1.92.0) */
    if (f === O.endPath) { out.length = pend; continue; }
    if (f === O.stroke || f === O.closeStroke || f === O.fill || f === O.eoFill || f === O.fillStroke || f === O.eoFillStroke || f === O.closeFillStroke || f === O.closeEOFillStroke) { if (oc.hid()) out.length = pend; else pend = out.length; continue; }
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
  /* desk-sized boxes standing as a paved field (tiles of 120/60, 150/75 or 180/90, ceiling tiles) are not desks (v1.94.0). The line between two tiles has a width in the picture, so the edges may stand a little apart */
  { const tl = tileCells(out.map(o => { const hz = Math.abs(o.ux) > .985, vt = Math.abs(o.uy) > .985; if (!hz && !vt) return { x0: 0, x1: 0, y0: 0, y1: 0 }; const w = (hz ? o.L : o.S) / mpp, h = (hz ? o.S : o.L) / mpp; return { x0: o.cx - w / 2, x1: o.cx + w / 2, y0: o.cy - h / 2, y1: o.cy + h / 2 }; }), .12);
    if (tl.some(Boolean)) { const keep = out.filter((_, i) => !tl[i]); out.length = 0; out.push(...keep); } }
  seatSides(gray, f, mpp, out);
  return out;
}
/* which long side of each desk has a chair: ink in a 60 cm strip beyond each long edge, skipping strips that run into another table or a return.
   Sets t.sit (+1|-1), t.seen (a chair was drawn), t.guests (2 when the other side has chairs too) */
export function seatSides(gray, f, mpp, out, extra = [], curves = null) {
  const g = gray.data, Wd = gray.cols, Hd = gray.rows;
  /* from a PDF: count the curved pieces (smaller than 70 cm) standing in the strip; a chair is several of them, a wall or a dimension line none */
  const cIdx = curves && new Map(); if (cIdx) { const G = .5 / mpp; curves.forEach(c => { if (c[2] * mpp > (c[3] ? .7 : .25)) return; const k = Math.floor(c[0] / G) + ',' + Math.floor(c[1] / G); (cIdx.get(k) || cIdx.set(k, []).get(k)).push(c); }); }
  const curvesIn = (t, s) => { const G = .5 / mpp, nx = -t.uy * s, ny = t.ux * s, d0 = t.S / 2 + .05, d1 = t.S / 2 + .7, hl = t.L * .48, seen = new Set(), at = [];
    for (let a = -hl; a <= hl; a += .25) for (let d = d0; d <= d1; d += .25) { const x = t.cx + (t.ux * a + nx * d) / mpp, y = t.cy + (t.uy * a + ny * d) / mpp, k = Math.floor(x / G) + ',' + Math.floor(y / G); if (seen.has(k)) continue; seen.add(k);
      for (const c of cIdx.get(k) || []) { const dx = c[0] - t.cx, dy = c[1] - t.cy, al = (dx * t.ux + dy * t.uy) * mpp, ac = (dx * nx + dy * ny) * mpp; if (Math.abs(al) <= hl && ac >= d0 && ac <= d1) at.push([al, ac, c[3]]); } }
    /* chairs: groups of curved pieces along the edge, a new chair after a 30 cm gap. Writing (dimension figures) is also slanted strokes,
       but its group is shallow: a chair reaches at least 20 cm out from the desk, or has true curves */
    at.sort((a, z) => a[0] - z[0]);
    const group = gap => { const cl = []; at.forEach(([a, ac, cu]) => { const c = cl[cl.length - 1]; if (c && a - c.b < gap) { c.b = a; c.n++; c.lo = Math.min(c.lo, ac); c.hi = Math.max(c.hi, ac); c.cu += cu; c.pts.push([a, ac]); } else cl.push({ a, b: a, n: 1, lo: ac, hi: ac, cu, pts: [[a, ac]] }); }); return cl; };
    /* the back of a chair drawn as an arch of short strokes (a row of chairs seen from behind): 30–70 cm wide, its middle bulging out from both ends (v1.80.2) */
    const arch = c => { const w = c.b - c.a; if (c.n < 10 || w < .3 || w > .75) return false; const m0 = c.a + w * .2, m1 = c.b - w * .2, mid = c.pts.filter(p => p[0] > m0 && p[0] < m1), ends = c.pts.filter(p => p[0] < c.a + w * .15 || p[0] > c.b - w * .15);
      if (mid.length < 3 || ends.length < 2) return false; const av = a => a.reduce((k, p) => k + p[1], 0) / a.length; return Math.abs(av(mid) - av(ends)) >= .025; };
    const mid = c => (c.a + c.b) / 2;
    /* chairs standing shoulder to shoulder (round a meeting table) merge into one long group: split it, about 66 cm a chair */
    const split = c => { const k = Math.max(1, Math.round((c.b - c.a + .1) / .6));   /* about 60 cm a chair (v1.79.0: three chairs along a 210 table were read as two at 66) */ return [...Array(k).keys()].map(i => c.a + (c.b - c.a) * (i + .5) / k); };
    const sg = group(.3).filter(c => c.hi - c.lo >= .2 || c.cu >= 3 || arch(c));
    /* how many chairs stand on this side: chairs side by side merge into one wide group, so count by width (a chair with its arms is about 60 cm, two guest chairs over a metre) */
    const runs = []; sg.forEach(c => { const r = runs[runs.length - 1]; if (r && c.a - r.b < .22) r.b = c.b; else runs.push({ a: c.a, b: c.b }); });
    return { count: runs.reduce((k, r) => k + Math.max(1, Math.floor((r.b - r.a) / .56)), 0),
      strong: sg.flatMap(c => t.kind === 'meeting' ? split(c) : [mid(c)]),
      weak: group(.2).filter(c => c.n >= 8 && Math.max(c.b - c.a, c.hi - c.lo) >= .08).map(mid) };   /* weak: the round back of a guest chair, seen from above */ };
  const ink = (t, s) => { const nx = -t.uy * s, ny = t.ux * s, d0 = (t.S / 2 + .08) / mpp, d1 = (t.S / 2 + .62) / mpp, hl = t.L * .4 / mpp; let n = 0, k = 0;
    for (let a = -hl; a <= hl; a += 2 / f) for (let d = d0; d <= d1; d += 2 / f) { const x = Math.round((t.cx + t.ux * a + nx * d) * f), y = Math.round((t.cy + t.uy * a + ny * d) * f); k++; if (x >= 0 && y >= 0 && x < Wd && y < Hd && g[y * Wd + x] < 170) n++; }
    return n / Math.max(1, k); };
  const others = out.concat(extra);
  /* a side is blocked when another table stands right in front of it: its centre close by, or its box reaching into the first 45 cm of that side's strip
     (a meeting table butting onto a manager's desk: its chairs are not the desk's guests – v1.79.0) */
  const inStrip = (t, s, o) => { if (o.x0 === undefined) return false; const nx = -t.uy * s, ny = t.ux * s, pts = [[o.x0, o.y0], [o.x1, o.y0], [o.x1, o.y1], [o.x0, o.y1], [o.cx, o.cy]];
    const al = pts.map(([x, y]) => ((x - t.cx) * t.ux + (y - t.cy) * t.uy) * mpp), ac = pts.map(([x, y]) => ((x - t.cx) * nx + (y - t.cy) * ny) * mpp);
    return Math.max(...ac) > t.S / 2 - .02 && Math.min(...ac) < t.S / 2 + .45 && Math.max(...al) > -t.L * .45 && Math.min(...al) < t.L * .45; };
  const blocked = (t, s) => others.some(o => o !== t && o !== t.ret && (Math.hypot(o.cx - (t.cx - t.uy * s * (t.S / 2 + .35) / mpp), o.cy - (t.cy + t.ux * s * (t.S / 2 + .35) / mpp)) * mpp < Math.max(o.S, .5) || (o.kind === 'meeting' || o.wide || o.L >= 2) && inStrip(t, s, o)));
  if (cIdx) { out.forEach(t => {
    const E = { strong: [], weak: [], count: 0 }, a0 = blocked(t, 1) ? E : curvesIn(t, 1), b0 = blocked(t, -1) ? E : curvesIn(t, -1), A = a0.strong, Bc = b0.strong;
    if (t.kind === 'meeting') { t.chairs = [A, Bc]; return; }
    /* the owner's rule, always: two chairs on one side and one on the other: the two are guest chairs and the single one is the worker's, never the reverse.
       Every chair counts, however it is drawn (a full chair, or just the round back of a guest chair) */
    /* two groups less than 62 cm apart are parts of one chair (its two arms) */
    const cnt = arr => { let k = 0, last = -9; [...arr].sort((x, y) => x - y).forEach(v => { if (v - last >= .62) { k++; last = v; } }); return k; };
    const a = a0.count || (Bc.length ? cnt(a0.weak) : 0), b = b0.count || (A.length ? cnt(b0.weak) : 0);

    t.seen = !!(a || b); t.na = a; t.nb = b;
    /* two chairs and more on each long side: people sit facing one another across it, a meeting table (v1.79.0) */
    if (a >= 2 && b >= 2 && t.L >= 2.0) { t.meetLike = true; const k0 = t.kind; t.kind = 'meeting'; t.chairs = [blocked(t, 1) ? [] : curvesIn(t, 1).strong, blocked(t, -1) ? [] : curvesIn(t, -1).strong]; t.kind = k0; }
    if (a && b) { t.sit = a <= b ? 1 : -1; t.guests = Math.min(2, Math.max(a, b)); if (a === b && a > 1) t.unsure = 'מספר שווה של כיסאות משני הצדדים: לא ברור מי העובד'; }
    else { t.sit = a ? 1 : -1; t.guests = 0; } });
    return; }
  out.forEach(t => { if (t.kind !== 'desk') return; const a = blocked(t, 1) ? 0 : ink(t, 1), b = blocked(t, -1) ? 0 : ink(t, -1);
    t.sit = a >= b ? 1 : -1; t.seen = Math.max(a, b) > .04; const other = t.sit > 0 ? b : a; t.guests = other > .04 && t.seen ? 2 : 0; });
}

/* ---------- 6. furniture read from the PDF's own lines: closed rectangles with their exact sizes, and X cabinets whose diagonals run corner to corner ---------- */
/* returns { rects: [{ cx, cy, w, h (drawing px, axis-aligned), x: has both diagonals }] } at the planner's scale s */
export async function pdfShapes(pdfjs, bytes, s) {
  const doc = await pdfjs.getDocument({ data: bytes.slice(0) }).promise, page = await doc.getPage(1), vp = page.getViewport({ scale: s }), ol = await page.getOperatorList(), O = pdfjs.OPS;
  const mul = (m, t) => [m[0] * t[0] + m[2] * t[1], m[1] * t[0] + m[3] * t[1], m[0] * t[2] + m[2] * t[3], m[1] * t[2] + m[3] * t[3], m[0] * t[4] + m[2] * t[5] + m[4], m[1] * t[4] + m[3] * t[5] + m[5]];
  let m = vp.transform.slice(), dash = false, pend = 0, clipped = [], tm = [1, 0, 0, 1, 0, 0], lm = tm, lead = 0, fresh = true, imgs = 0; const st = [], subs = [], tHid = [], tVis = [], oc = await ocTrack(pdfjs, doc);
  const P = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const bez = (f, c1, c2, e) => { const a = f[f.length - 1]; for (const t of [.25, .5, .75, 1]) { const u = 1 - t; f.push([u * u * u * a[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * e[0], u * u * u * a[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * e[1]]); } };
  for (let i = 0; i < ol.fnArray.length; i++) {
    const f = ol.fnArray[i], a = ol.argsArray[i];
    if (oc.op(f, a)) continue;
    /* how each path is painted (v1.92.0). A path that is ended without being painted is a clipping box, not a line of the drawing (unless a shading is then poured
       into it); one on a layer switched off in the PDF is not on the sheet; one stroked with a dash pattern is marked (dash), and each path keeps its layer's name (ly) */
    if (f === O.endPath) { clipped = subs.slice(pend); clipped.forEach(sp => { sp.np = 1; }); pend = subs.length; continue; }
    if (f === O.shadingFill) { clipped.forEach(sp => { sp.np = 0; }); clipped = []; continue; }
    if (f === O.stroke || f === O.closeStroke || f === O.fill || f === O.eoFill || f === O.fillStroke || f === O.eoFillStroke || f === O.closeFillStroke || f === O.closeEOFillStroke) {
      const hid = oc.hid(), ly = oc.name(), strokes = f !== O.fill && f !== O.eoFill;
      for (let k = pend; k < subs.length; k++) { const sp = subs[k]; if (hid) sp.np = 1; if (ly) sp.ly = ly; if (strokes) { sp.stk = 1; if (dash) sp.dash = 1; } }
      pend = subs.length; continue; }
    /* where each run of writing starts, and whether its layer is switched off (v1.93.0): writing on a switched-off layer is not on the sheet either */
    if (f === O.paintImageXObject || f === O.paintInlineImageXObject || f === O.paintImageXObjectRepeat) { if (!oc.hid()) imgs++; continue; }
    if (f === O.beginText) { tm = [1, 0, 0, 1, 0, 0]; lm = tm; fresh = true; continue; }
    if (f === O.setTextMatrix) { if (a && a.length >= 6) { tm = lm = Array.from(a).slice(0, 6); fresh = true; } continue; }
    if (f === O.moveText || f === O.setLeadingMoveText) { if (f === O.setLeadingMoveText) lead = -a[1]; lm = mul(lm, [1, 0, 0, 1, a[0], a[1]]); tm = lm; fresh = true; continue; }
    if (f === O.setLeading) { lead = a[0]; continue; }
    if (f === O.nextLine) { lm = mul(lm, [1, 0, 0, 1, 0, -lead]); tm = lm; fresh = true; continue; }
    if (f === O.showText || f === O.showSpacedText || f === O.nextLineShowText || f === O.nextLineSetSpacingShowText) { if (fresh) { const q = P(tm[4], tm[5]); (oc.hid() ? tHid : tVis).push(q); fresh = false; } continue; }
    if (f === O.setDash) { dash = dashOn(a && a[0]); continue; }
    if (f === O.setGState) { if (a && Array.isArray(a[0])) for (const kv of a[0]) if (kv && kv[0] === 'D' && kv[1]) dash = dashOn(kv[1][0]); continue; }
    if (f === O.save) st.push([m, dash]); else if (f === O.restore) { if (st.length) [m, dash] = st.pop(); clipped = []; }
    else if (f === O.transform) m = mul(m, a);
    else if (f === O.paintFormXObjectBegin) { st.push([m, dash]); if (a && a[0]) m = mul(m, a[0]); } else if (f === O.paintFormXObjectEnd) { if (st.length) [m, dash] = st.pop(); }
    else if (f === O.constructPath) {
      const ops = a[0], co = a[1]; let j = 0, cur = null;
      for (const op of ops) {
        /* f: the same path with its curves walked in four steps each, to measure the shape of a rounded outline (v1.83.0) */
        if (op === O.moveTo) { const q = P(co[j], co[j + 1]); cur = { p: [q], c: 0, f: [q] }; subs.push(cur); j += 2; }
        else if (op === O.lineTo) { if (cur) { const q = P(co[j], co[j + 1]); cur.p.push(q); cur.f.push(q); } j += 2; }
        else if (op === O.curveTo) { if (cur) { cur.c++; const e = P(co[j + 4], co[j + 5]); bez(cur.f, P(co[j], co[j + 1]), P(co[j + 2], co[j + 3]), e); cur.p.push(e); } j += 6; }
        else if (op === O.curveTo2 || op === O.curveTo3) { if (cur) { cur.c++; const e = P(co[j + 2], co[j + 3]), k = P(co[j], co[j + 1]); bez(cur.f, op === O.curveTo2 ? cur.f[cur.f.length - 1] : k, op === O.curveTo2 ? k : e, e); cur.p.push(e); } j += 4; }
        else if (op === O.closePath) { if (cur) cur.z = 1; }
        else if (op === O.rectangle) { const x = co[j], y = co[j + 1], w = co[j + 2], h = co[j + 3]; subs.push({ p: [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h), P(x, y)], c: 0 }); cur = null; j += 4; }
      }
    }
  }
  { let w = 0; for (const sp of subs) if (!sp.np) subs[w++] = sp; subs.length = w; }   /* clipping boxes and switched-off layers are gone from here on (v1.92.0) */
  /* every straight piece, indexed by its ends, to look up diagonals */
  const G = 6, idx = new Map(), key = (x, y) => (Math.floor(x / G) * 73856093) ^ Math.floor(y / G);
  const segs = [], sl = [];   /* sl: the slanted straight pieces, with both ends (a stair's break line, an arrowhead's legs) */
  subs.forEach(sp => { if (sp.c) return; for (let i = 1; i < sp.p.length; i++) { const sg = [sp.p[i - 1], sp.p[i]]; sg.dash = sp.dash; sg.ly = sp.ly; segs.push(sg); if (Math.abs(sg[0][0] - sg[1][0]) > .4 && Math.abs(sg[0][1] - sg[1][1]) > .4) sl.push(Object.assign([sg[0][0], sg[0][1], sg[1][0], sg[1][1]], { dash: sp.dash, ly: sp.ly })); for (const e of sg) { const k = key(e[0], e[1]); (idx.get(k) || idx.set(k, []).get(k)).push(sg); } } });
  const near = (x, y, tol) => { const out = []; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const l = idx.get(key(x + dx * G, y + dy * G)); if (l) out.push(...l); } return out.filter(sg => sg.some(e => Math.abs(e[0] - x) < tol && Math.abs(e[1] - y) < tol)); };
  const hasLine = (a, b, tol) => near(a[0], a[1], tol).some(sg => { const [p, q] = Math.abs(sg[0][0] - a[0]) < tol && Math.abs(sg[0][1] - a[1]) < tol ? sg : [sg[1], sg[0]]; return Math.abs(q[0] - b[0]) < tol && Math.abs(q[1] - b[1]) < tol; });
  const rects = [];
  for (const sp of subs) {
    if (sp.c) continue; let p = sp.p; if (p.length > 2 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 1e-3 * (1 + s)) p = p.slice(0, -1);
    if (p.length !== 4) continue;
    let ok = true; for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) % 4]; if (Math.abs(a[0] - b[0]) > .4 && Math.abs(a[1] - b[1]) > .4) { ok = false; break; } }
    if (!ok) continue;
    const xs = p.map(q => q[0]), ys = p.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (x1 - x0 < 3 || y1 - y0 < 3) continue;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    { const twin = rects.find(r => Math.abs(r.cx - cx) < 1.5 && Math.abs(r.cy - cy) < 1.5 && Math.abs(r.w - (x1 - x0)) < 1.5 && Math.abs(r.h - (y1 - y0)) < 1.5);   /* the same box drawn twice */
      if (twin) { if (sp.stk) { if (!twin.stk) { twin.dash = !!sp.dash; twin.stk = 1; } else if (!sp.dash) twin.dash = false; } if (twin.ly && layerKind(twin.ly) && !layerKind(sp.ly)) twin.ly = sp.ly || ''; continue; } }   /* drawn once in a whole line, or once on a layer that is not ruled out: that one counts */
    const tol = Math.max(1.5, Math.hypot(x1 - x0, y1 - y0) * .03);
    /* d: one diagonal only (a return grille, a recess, a duct, a tall cupboard), never an X and never a desk (v1.80.0) */
    const d1 = hasLine([x0, y0], [x1, y1], tol) || hasLine([x1, y1], [x0, y0], tol), d2 = hasLine([x1, y0], [x0, y1], tol) || hasLine([x0, y1], [x1, y0], tol), x = d1 && d2;
    rects.push({ cx, cy, w: x1 - x0, h: y1 - y0, x, d: d1 !== d2, dash: !!sp.dash, ly: sp.ly || '', stk: sp.stk || 0 });
  }
  /* boxes drawn as four separate lines: two equal horizontal lines joined at both ends by vertical ones */
  const hs = [], vs = [];
  for (const sg of segs) { const [a, b] = sg; let l = null; if (Math.abs(a[1] - b[1]) < .4 && Math.abs(a[0] - b[0]) > 3) hs.push(l = [a[1], Math.min(a[0], b[0]), Math.max(a[0], b[0])]); else if (Math.abs(a[0] - b[0]) < .4 && Math.abs(a[1] - b[1]) > 3) vs.push(l = [a[0], Math.min(a[1], b[1]), Math.max(a[1], b[1])]); if (l) { l.dash = sg.dash; l.ly = sg.ly; } }
  /* an edge hidden in its middle by what stands on it (a chair drawn over the desk's front): two pieces on one line, each reaching a corner, are one edge.
     The gap may take up to 45% of the edge and each piece is at least 15% of it */
  const bridge = arr => { const by = new Map(); arr.forEach(l => { const k = Math.round(l[0] / .8); (by.get(k) || by.set(k, []).get(k)).push(l); }); const add = [];
    for (const g of by.values()) { if (g.length < 2 || g.length > 40) continue; g.sort((a, z) => a[1] - z[1]);
      for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) { const a = g[i], z = g[j], gap = z[1] - a[2], span = z[2] - a[1]; if (gap <= 1.2 || Math.abs(a[0] - z[0]) > .4) continue;
        if (gap <= span * .45 && a[2] - a[1] >= span * .15 && z[2] - z[1] >= span * .15) add.push([(a[0] + z[0]) / 2, a[1], z[2]]); } }
    return add; };
  /* a line drawn in pieces that meet end to end (the top of a desk split where another line touches it): the pieces joined are one line too (v1.80.2) */
  const join = arr => { const by = new Map(); arr.forEach(l => { const k = Math.round(l[0] / .8); (by.get(k) || by.set(k, []).get(k)).push(l); }); const add = [];
    for (const g of by.values()) { if (g.length < 2 || g.length > 400) continue; g.sort((a, z) => a[1] - z[1]); let cur = null, parts = 0;
      const flush = () => { if (cur && parts > 1) add.push(cur); };
      for (const l of g) { if (cur && Math.abs(l[0] - cur[0]) < .5 && l[1] <= cur[2] + .6) { if (l[2] > cur[2]) { cur = [cur[0], cur[1], l[2]]; parts++; } } else { flush(); cur = l.slice(); parts = 1; } }
      flush(); }
    return add; };
  const hsB = hs.concat(bridge(hs), join(hs)), vsB = vs.concat(bridge(vs), join(vs));
  const B = 1.5, kk = (a, b) => Math.round(a / B) + ',' + Math.round(b / B), hm = new Map(), vm = new Map();
  hsB.forEach(h => { const k = kk(h[1], h[2]); (hm.get(k) || hm.set(k, []).get(k)).push(h); });
  vsB.forEach(v => { const k = kk(v[1], v[2]); (vm.get(k) || vm.set(k, []).get(k)).push(v[0]); });
  const vAt = (x, ya, yb) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = vm.get((Math.round(ya / B) + i) + ',' + (Math.round(yb / B) + j)); if (l && l.some(vx => Math.abs(vx - x) < 1.2)) return true; } return false; };
  for (const list of hm.values()) {
    if (list.length < 2 || list.length > 60) continue; list.sort((a, z) => a[0] - z[0]);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], z = list[j], w = (a[2] - a[1] + z[2] - z[1]) / 2, h = z[0] - a[0], r = h / w; if (h < 3 || r < .18 || r > 5.5) continue;
      if (Math.abs(a[1] - z[1]) > 1.2 || Math.abs(a[2] - z[2]) > 1.2 || !vAt(a[1], a[0], z[0]) || !vAt(a[2], a[0], z[0])) continue;
      const cx = (a[1] + a[2]) / 2, cy = (a[0] + z[0]) / 2;
      if (rects.some(q => Math.abs(q.cx - cx) < 1.5 && Math.abs(q.cy - cy) < 1.5 && Math.abs(q.w - w) < 1.5 && Math.abs(q.h - h) < 1.5)) continue;
      const tol = Math.max(1.5, Math.hypot(w, h) * .03), x0 = cx - w / 2, x1 = cx + w / 2, y0 = a[0], y1 = z[0];
      const d1 = hasLine([x0, y0], [x1, y1], tol) || hasLine([x1, y1], [x0, y0], tol), d2 = hasLine([x1, y0], [x0, y1], tol) || hasLine([x0, y1], [x1, y0], tol), x = d1 && d2;
      rects.push({ cx, cy, w, h, x, d: d1 !== d2, dash: !!(a.dash && z.dash), ly: a.ly && a.ly === z.ly ? a.ly : '' });
    }
  }
  /* chairs, plants and door swings are drawn with curves: the middle of each curved piece, to tell where a chair stands */
  /* chairs are also drawn as arcs made of short slanted strokes: each such stroke counts as a small curved piece */
  const curves = []; subs.forEach(sp => { if (sp.p.length < 2) return;
    if (sp.c) { const xs = sp.p.map(q => q[0]), ys = sp.p.map(q => q[1]), cv = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2, Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)), 1];
      /* a quarter circle drawn alone (the swing of a door, of a cupboard door or of a casement): marked with its hinge, the corner it turns on (v1.86.0) */
      const h = !sp.z && sp.f ? quarterArc(sp.f) : null; if (h) cv.push(0, 1, h[0], h[1]);
      curves.push(cv); return; }
    for (let i = 1; i < sp.p.length; i++) { const a = sp.p[i - 1], b = sp.p[i], dx = Math.abs(a[0] - b[0]), dy = Math.abs(a[1] - b[1]); if (dx > .3 && dy > .3) curves.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(dx, dy), 0, Math.sign((b[0] - a[0]) * (b[1] - a[1]))]); } });
  /* reference tags: a circle cut across by a horizontal line (the grid and elevation marks, "אל 11"). What is written inside them is not a chair */
  const tags = [];
  subs.forEach(sp => { if (!sp.c || sp.p.length < 3) return; const xs = sp.p.map(q => q[0]), ys = sp.p.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), w = x1 - x0, h = y1 - y0;
    if (w < 4 || Math.abs(w - h) > w * .12) return; const cy = (y0 + y1) / 2, tol = Math.max(1, w * .06);
    if (hasLine([x0, cy], [x1, cy], tol) || hasLine([x1, cy], [x0, cy], tol)) tags.push([(x0 + x1) / 2, cy, w / 2]); });
  const inTag = (x, y) => tags.some(t => Math.hypot(x - t[0], y - t[1]) < t[2] * 1.05);
  /* thin panels: two long parallel lines a few centimetres apart, overlapping along most of their length (the ends of a U-shaped screen may differ) */
  const thin = [], minL = 18 * s, maxG = 12 * s;
  for (const [list, hz] of [[hs, true], [vs, false]]) {
    const L = list.filter(q => q[2] - q[1] >= minL).sort((a, z) => a[0] - z[0]);
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length && L[j][0] - L[i][0] <= maxG; j++) {
      const a = L[i], z = L[j], g = z[0] - a[0]; if (g < .5) continue;
      if (a.dash || z.dash || layerKind(a.ly) || layerKind(z.ly)) continue;   /* a screen is two whole lines: one in dashes (something above) or on a layer that rules furniture out does not make one (v1.93.0) */
      const o0 = Math.max(a[1], z[1]), o1 = Math.min(a[2], z[2]), ov = o1 - o0; if (ov < .8 * Math.min(a[2] - a[1], z[2] - z[1])) continue;
      const mid = (a[0] + z[0]) / 2, c = (o0 + o1) / 2, len = Math.max(a[2], z[2]) - Math.min(a[1], z[1]);
      thin.push(hz ? { cx: c, cy: mid, w: len, h: g, hz } : { cx: mid, cy: c, w: g, h: len, hz });
    }
  }
  /* a box filled with hatching (a column, a wall's section, a drain in the facade) has many slanted strokes inside, not just its own two diagonals:
     it is structure, never a cabinet (v1.79.0, from the יעל תקשורת drawing: the red cross-hatched columns were taken for cabinets) */
  { const SG = 12, sIdx = new Map(); sl.forEach(q => { const mx = (q[0] + q[2]) / 2, my = (q[1] + q[3]) / 2, k = Math.floor(mx / SG) + ',' + Math.floor(my / SG); (sIdx.get(k) || sIdx.set(k, []).get(k)).push(q); });
    for (const r of rects) { const x0 = r.cx - r.w / 2 + r.w * .04, x1 = r.cx + r.w / 2 - r.w * .04, y0 = r.cy - r.h / 2 + r.h * .04, y1 = r.cy + r.h / 2 - r.h * .04, dg = Math.hypot(r.w, r.h); let n = 0;
      for (let gx = Math.floor(x0 / SG); gx <= Math.floor(x1 / SG); gx++) for (let gy = Math.floor(y0 / SG); gy <= Math.floor(y1 / SG); gy++) for (const q of sIdx.get(gx + ',' + gy) || []) {
        const mx = (q[0] + q[2]) / 2, my = (q[1] + q[3]) / 2; const ln = Math.hypot(q[2] - q[0], q[3] - q[1]), ad = Math.abs(q[2] - q[0]) / Math.max(1e-6, Math.abs(q[3] - q[1]));
        if (mx > x0 && mx < x1 && my > y0 && my < y1 && ln < dg * .85 && ln >= Math.min(r.w, r.h) * .5 && ad > .6 && ad < 1.7) n++; }
      r.hatch = n >= 4; if (r.hatch) r.x = false; } }
  /* round tables: a closed curve as wide as it is high (a circle drawn in one path) */
  const rounds = []; subs.forEach(sp => { if (!sp.c || sp.p.length < 3 || sp.dash || layerKind(sp.ly)) return;   /* a circle in dashes (a turning circle, a light above) or on a ruled-out layer is not a round table (v1.93.0) */
    const a = sp.p[0], z = sp.p[sp.p.length - 1], xs = sp.p.map(q => q[0]), ys = sp.p.map(q => q[1]), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    if (w < 4 || Math.abs(w - h) > Math.max(w, h) * .08 || Math.hypot(a[0] - z[0], a[1] - z[1]) > w * .04) return; rounds.push([(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2, (w + h) / 2]); });
  /* tables whose outline is not a plain rectangle (v1.83.0): rounded or cut corners, an oval, round ends, a boat. And a circle drawn as a polygon of short straight pieces */
  const soft = []; subs.forEach(sp => { if (!sp.f || sp.f.length < 5) return; const o = softOutline(sp.f, !!sp.z); if (!o) return;
    if (o.soft === 'round') { if (!sp.c && !sp.dash && !layerKind(sp.ly)) rounds.push([o.cx, o.cy, (o.w + o.h) / 2]); return; }
    o.dash = !!sp.dash; o.ly = sp.ly || '';
    const same = q => Math.abs(q.cx - o.cx) < 1.5 && Math.abs(q.cy - o.cy) < 1.5 && Math.abs(q.w - o.w) < 1.5 && Math.abs(q.h - o.h) < 1.5;
    if (!rects.some(same) && !soft.some(same)) soft.push(o); });
  /* a desk and its return drawn as one L-shaped outline (v1.87.0): kept apart, and cut into a desk and a return when the scale is known */
  const ells = []; subs.forEach(sp => { if (!sp.f || sp.f.length < 6) return; const o = lOutline(sp.f, !!sp.z); if (!o) return; o.dash = !!sp.dash; o.ly = sp.ly || '';
    if (!ells.some(q => Math.abs(q.x0 - o.x0) < 1.5 && Math.abs(q.x1 - o.x1) < 1.5 && Math.abs(q.y0 - o.y0) < 1.5 && Math.abs(q.y1 - o.y1) < 1.5 && q.mx === o.mx && q.my === o.my)) ells.push(o); });
  /* where the drawing's writing stands (when it is real text), to know a labelled box (a printer, a bin) from a chair */
  let texts = []; try { const tc = await page.getTextContent(); texts = tc.items.filter(i => i.str && i.str.trim()).map(i => { const m2 = pdfjs.Util.transform(vp.transform, i.transform); /* [3],[4]: the middle of the writing, [5],[6]: its length and height in px (v1.90.0), to tell what is written inside a mark's circle */
    const fh = Math.hypot(m2[2], m2[3]) || 0, ad = Math.hypot(m2[0], m2[1]) || 1, wp = (i.width || 0) * s;
    return [m2[4], m2[5], i.str.trim(), m2[4] + m2[0] / ad * wp / 2 + (fh ? m2[2] / fh : 0) * fh * .35, m2[5] + m2[1] / ad * wp / 2 + (fh ? m2[3] / fh : 0) * fh * .35, wp, fh]; }); } catch (e) {}
  /* a drawing with hundreds of lines and no writing at all: its writing is most likely drawn as lines (AutoCAD's SHX fonts, or text turned into geometry), so heights, the written scale and words are not read. The planner says so (v1.92.1) */
  if (tHid.length && texts.length) { const at = (list, t) => list.some(q => Math.abs(q[0] - t[0]) < 1.5 && Math.abs(q[1] - t[1]) < 1.5); texts = texts.filter(t => !at(tHid, t) || at(tVis, t)); }   /* a run that starts where only switched-off writing starts */
  const noText = !texts.length && !tHid.length && segs.length >= 300;
  /* a picture is painted and there is hardly a line in the file: the drawing is most likely kept in it as a picture (a raster view, a scan). The planner says so (v1.93.0) */
  const noLines = imgs > 0 && segs.length < 40 && curves.length < 40;
  return { noText, noLines, rects: rects.filter(r => !inTag(r.cx, r.cy)), curves: curves.filter(c => !inTag(c[0], c[1])), tags, thin, texts, hs, vs, sl, rounds: rounds.filter(c => !inTag(c[0], c[1])), soft: soft.filter(c => !inTag(c.cx, c.cy)), ells };
}

/* ---------- tables that are not a plain rectangle (v1.83.0, from the drawing-conventions study of 11 Dec 2026) ---------- */
/* One closed outline, walked point by point (curves already cut into short steps). It is read only when it stands square to the sheet and bulges nowhere inwards.
   rc: a rectangle with rounded or cut corners: it fills 93% and more of its box and has a straight piece along each of the four sides, half the side and more.
   ov: an oval, round ends or a boat: it fills 74–93% of its box. shape says which of our tops is nearest (ellipse, oval = round ends, egg = long sides bowing out, round = corners).
   round: as wide as it is high, filling its box like a circle (74–80%), drawn with twelve points and more: a circle made of short straight pieces.
   Anything else (a plain four-point box, an open line, a shape with a dent, a triangle, a cloud) returns null */
export function softOutline(f, closed = false) {
  let p = []; for (const q of f) { const z = p[p.length - 1]; if (!z || Math.hypot(q[0] - z[0], q[1] - z[1]) > 1e-3) p.push(q); }
  if (p.length < 5) return null;
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), w = x1 - x0, h = y1 - y0, dg = Math.hypot(w, h);
  if (w < 3 || h < 3) return null;
  if (Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < dg * .01) p = p.slice(0, -1); else if (!closed) return null;
  const n = p.length; if (n < 5) return null;
  let area = 0, pos = 0, neg = 0; const tol = Math.max(.6, Math.min(w, h) * .012), cov = [0, 0, 0, 0];
  for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], c = p[(i + 2) % n]; area += a[0] * b[1] - b[0] * a[1];
    const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), lim = Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - b[0], c[1] - b[1]) * .02 + 1e-6;
    if (cr > lim) pos++; else if (cr < -lim) neg++;
    if (Math.abs(a[1] - b[1]) < tol) { if (Math.abs(a[1] - y0) < tol) cov[0] += Math.abs(a[0] - b[0]); else if (Math.abs(a[1] - y1) < tol) cov[1] += Math.abs(a[0] - b[0]); }
    if (Math.abs(a[0] - b[0]) < tol) { if (Math.abs(a[0] - x0) < tol) cov[2] += Math.abs(a[1] - b[1]); else if (Math.abs(a[0] - x1) < tol) cov[3] += Math.abs(a[1] - b[1]); } }
  if (pos && neg) return null;   /* a dent: not a table top */
  const fill = Math.abs(area) / 2 / (w * h), o = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w, h, fill };
  const hz = w >= h, lg = (hz ? Math.min(cov[0], cov[1]) / w : Math.min(cov[2], cov[3]) / h), sh = (hz ? Math.min(cov[2], cov[3]) / h : Math.min(cov[0], cov[1]) / w);
  if (fill >= .93) { if (fill > 1.001 || lg < .5 || sh < .5) return null; return { ...o, soft: 'rc', shape: 'round' }; }
  if (fill < .74) return null;
  if (Math.abs(w - h) <= Math.max(w, h) * .08) return fill <= .8 && n >= 12 ? { ...o, soft: 'round' } : null;
  return { ...o, soft: 'ov', shape: lg >= .35 ? (sh >= .3 ? 'round' : 'oval') : fill < .82 ? 'ellipse' : 'egg' };
}
/* a table read from a rounded outline stays only with people sitting at it: a chair on each long side and three chairs in all.
   Without them the same outline is a rug, a bath, a planter, a basin, an island or a car. Fewer than two a side: marked for a look */
export function softKeep(t) {
  if (!t.soft) return true; const a = t.chairs ? t.chairs[0].length : 0, b = t.chairs ? t.chairs[1].length : 0;
  if (!a || !b || a + b < 3) return false;
  if ((a < 2 || b < 2) && t.st === 'ok') { t.st = 'check'; t.why = `קו מתאר מעוגל, ${Math.round(t.L * 100)}×${Math.round(t.S * 100)} ס״מ, ורק ${a + b} כיסאות לידו: שולחן ישיבות, או שטיח עם כורסאות`; }
  return true;
}

/* ---------- a desk and its return drawn as one outline (v1.87.0, from the drawing-conventions study of 15 Dec 2026) ---------- */
/* One closed outline in the shape of an L, square to the sheet: its box with one corner cut out. The inner corner may be rounded or cut a little.
   Two sides of the box are drawn in full; of the other two only a piece is drawn, starting at the corner opposite the missing one: a (along x, the width of
   the upright arm) and b (along y, the thickness of the lying arm). The outline's area must be that of the L, plus at most 35% of the cut-out corner
   (a fillet or a small chamfer), and the two inner edges must be straight along 60% of their length. Returns { x0, y0, x1, y1, mx, my (which corner is missing: -1 = x0 / y0, 1 = x1 / y1), a, b } in the units given, or null.
   A plain box, a U, a T, a step with two cuts, a triangle, a wave-shaped or a half-cut top return null */
export function lOutline(f, closed = false) {
  let p = []; for (const q of f) { const z = p[p.length - 1]; if (!z || Math.hypot(q[0] - z[0], q[1] - z[1]) > 1e-3) p.push(q); }
  if (p.length < 6 || p.length > 80) return null;
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), w = x1 - x0, h = y1 - y0;
  if (w < 3 || h < 3) return null;
  if (Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < Math.hypot(w, h) * .01) p = p.slice(0, -1); else if (!closed) return null;
  const n = p.length; if (n < 6) return null;
  const tol = Math.max(.6, Math.min(w, h) * .012), S = { t: [], b: [], l: [], r: [] }; let area = 0;
  for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1];
    if (Math.abs(a[1] - b[1]) < tol && Math.abs(a[0] - b[0]) > tol) { if (Math.abs(a[1] - y0) < tol) S.t.push([Math.min(a[0], b[0]), Math.max(a[0], b[0])]); else if (Math.abs(a[1] - y1) < tol) S.b.push([Math.min(a[0], b[0]), Math.max(a[0], b[0])]); }
    if (Math.abs(a[0] - b[0]) < tol && Math.abs(a[1] - b[1]) > tol) { if (Math.abs(a[0] - x0) < tol) S.l.push([Math.min(a[1], b[1]), Math.max(a[1], b[1])]); else if (Math.abs(a[0] - x1) < tol) S.r.push([Math.min(a[1], b[1]), Math.max(a[1], b[1])]); } }
  area = Math.abs(area) / 2;
  /* each side of the box: how much of it is drawn, and from where to where */
  const ext = (iv, lo, hi) => { if (!iv.length) return { len: 0, lo: hi, hi: lo }; iv.sort((a, z) => a[0] - z[0]); let len = 0, c = iv[0].slice(); for (const v of iv.slice(1)) { if (v[0] <= c[1] + tol) c[1] = Math.max(c[1], v[1]); else { len += c[1] - c[0]; c = v.slice(); } } len += c[1] - c[0]; return { len, lo: iv[0][0], hi: Math.max(...iv.map(v => v[1])) }; };
  const T = ext(S.t, x0, x1), B = ext(S.b, x0, x1), L = ext(S.l, y0, y1), R = ext(S.r, y0, y1), full = (e, d) => e.len >= d - 2 * tol;
  const fh = [full(T, w), full(B, w)], fv = [full(L, h), full(R, h)];
  if (fh[0] === fh[1] || fv[0] === fv[1]) return null;   /* exactly one lying side and one upright side run the whole way */
  const my = fh[0] ? 1 : -1, mx = fv[0] ? 1 : -1, ph = my < 0 ? T : B, pv = mx < 0 ? L : R;   /* the missing corner is where the two part-drawn sides would meet */
  /* the part-drawn sides are each one piece, starting at the far corner */
  if (ph.len < 3 || pv.len < 3 || ph.hi - ph.lo > ph.len + tol || pv.hi - pv.lo > pv.len + tol) return null;
  if (Math.abs((mx < 0 ? ph.hi - x1 : ph.lo - x0)) > tol || Math.abs((my < 0 ? pv.hi - y1 : pv.lo - y0)) > tol) return null;
  const a = ph.len, b = pv.len; if (w - a < 3 || h - b < 3) return null;
  /* the two inner edges are drawn straight along 60% and more of their length each: a rounded or cut inner corner takes the rest. A stepped or wavy inside is not an L */
  { const xi = mx < 0 ? x1 - a : x0 + a, yi = my < 0 ? y1 - b : y0 + b; let iv = 0, ih = 0;
    for (let i = 0; i < n; i++) { const c = p[i], d = p[(i + 1) % n];
      if (Math.abs(c[0] - xi) < tol && Math.abs(d[0] - xi) < tol) iv += Math.abs(c[1] - d[1]); else if (Math.abs(c[1] - yi) < tol && Math.abs(d[1] - yi) < tol) ih += Math.abs(c[0] - d[0]); }
    if (iv < (h - b) * .6 || ih < (w - a) * .6) return null; }
  const exact = w * b + a * (h - b), notch = (w - a) * (h - b);
  if (area < exact - .03 * w * h || area > exact + .35 * notch) return null;
  return { x0, y0, x1, y1, mx, my, a, b };
}

/* ---------- dimension lines and reference marks (v1.90.0, from the drawing-conventions study of 18 Dec 2026) ---------- */
/* A dimension line carries a terminator at each end: an oblique stroke (the "architectural tick", a short stroke at about 45 degrees whose middle sits on the line),
   an arrowhead (two short slanted legs meeting at the end) or a dot. With oblique strokes the line often runs a little past the stroke, so the stroke may sit
   up to 20 cm in from the end. Both strokes of one dimension lean the same way.
   hz: the line is horizontal, at c, from lo to hi (drawing px); otherwise vertical. True only when BOTH ends carry a terminator: a line of the furniture
   (a counter's shelf, a bench's trunking, the edge of a return) has none */
function dimEnd(lines, mpp, hz, c, e, dir) {
  const sl = lines.sl || [], on = .015 / mpp, inn = .2 / mpp, out = .03 / mpp; let legs = 0, tick = 0;
  for (const q of sl) { const l = Math.hypot(q[2] - q[0], q[3] - q[1]) * mpp; if (l < .03 || l > .45) continue;
    const mx = (q[0] + q[2]) / 2, my = (q[1] + q[3]) / 2, al = ((hz ? mx : my) - e) * dir, ac = Math.abs((hz ? my : mx) - c);
    const dx = Math.abs(q[2] - q[0]), dy = Math.abs(q[3] - q[1]), r = dx / Math.max(1e-6, dy);
    /* the stroke: 4 cm and more, leaning 25–65 degrees, crossing the line with its middle on it */
    if (!tick && l >= .04 && r > .45 && r < 2.2 && ac <= on && al <= out && al >= -inn) { const a0 = hz ? q[1] : q[0], a1 = hz ? q[3] : q[2]; if ((a0 - c) * (a1 - c) < 0) tick = (q[2] - q[0]) * (q[3] - q[1]) > 0 ? 1 : -1; }
    /* an arrowhead's leg: one of its ends at the line's end, the leg lying back along the line */
    const ex = hz ? e : c, ey = hz ? c : e, n0 = Math.hypot(q[0] - ex, q[1] - ey) < .02 / mpp, n1 = Math.hypot(q[2] - ex, q[3] - ey) < .02 / mpp;
    if ((n0 || n1) && l <= .4 && al < 0) legs++; }
  if (tick) return tick;
  if (legs >= 2) return 2;
  const ex = hz ? e : c, ey = hz ? c : e;
  return (lines.curves || []).some(k => k[3] && k[2] * mpp <= .12 && Math.hypot(k[0] - ex, k[1] - ey) < .03 / mpp) ? 3 : 0;
}
export function dimLine(lines, mpp, hz, c, lo, hi) {
  if (!lines || !(mpp > 0) || !(hi > lo) || (hi - lo) * mpp < .25) return false;
  const a = dimEnd(lines, mpp, hz, c, lo, -1); if (!a) return false;
  const b = dimEnd(lines, mpp, hz, c, hi, 1); if (!b) return false;
  return !(Math.abs(a) === 1 && Math.abs(b) === 1 && a !== b);   /* two strokes leaning opposite ways are not one dimension */
}
/* A reference mark drawn as a circle is not a round table. Grid bubbles, door numbers, section and elevation heads and level marks are drawn at a fixed size
   on paper (about 5–12 mm), which is 50–120 cm on a 1:100 plan: the size of a round table. Any one of these says it is a mark:
   - a short code written in it and nothing else: one to three digits, one or two letters (Latin or Hebrew, with or without an apostrophe), or a letter with digits
     (A, 12, B3, 1a, א, ב'). A product tag with a hyphen (T-1, FT-02) is not a code: architects write those inside the furniture itself.
     Neither is a number that gives the circle's own diameter or radius (80, D120, R60);
   - a straight line across it through its middle, from rim to rim, no longer than 1.8 of its diameter (the cross of a level mark, the split of a section head).
     A floor joint or an axis running under a table is far longer;
   - a straight line (whole or dashed) that ends on its rim and points at its middle, 1.2 diameters and more long, with nothing like it leaving the opposite side:
     the axis the bubble belongs to.
   Returns the reason in Hebrew, or ''. The planner asks only for a circle with fewer than three chairs round it */
export function bubbleWhy(sh, mpp, cx, cy, dpx) {
  if (!sh || !(mpp > 0) || !(dpx > 0)) return '';
  const r = dpx / 2, CODE = /^(?:\d{1,3}|[A-Za-z]{1,2}'?|[\u05d0-\u05ea]{1,2}['\u05f3]?|[A-Za-z]\d{1,3}|\d{1,3}[A-Za-z])$/;
  const inC = (sh.texts || []).filter(t => Math.hypot((t[3] === undefined ? t[0] : t[3]) - cx, (t[4] === undefined ? t[1] : t[4]) - cy) < r * .85);
  /* a number that is the circle's own size (its diameter or radius, in cm or mm) is the table's dimension, not a code */
  const dcm = dpx * mpp * 100, own = t => { const n = +(String(t[2]).match(/\d+/) || [0])[0]; return n > 0 && [dcm, dcm / 2, dcm * 10, dcm * 5].some(v => Math.abs(n - v) <= v * .12); };
  if (inC.length && inC.length <= 2 && inC.every(t => CODE.test(String(t[2]).replace(/\s+/g, '')) && !own(t))) return `בתוך העיגול כתוב "${inC.map(t => t[2]).join(' ')}": סימון (ציר, מספר דלת או הפניה), ולא שולחן עגול`;
  const segs = (sh.hs || []).map(l => [l[1], l[0], l[2], l[0]]).concat((sh.vs || []).map(l => [l[0], l[1], l[0], l[2]]), sh.sl || []);
  const tolC = dpx * .06, ray = new Map(); let across = false;
  for (const q of segs) { const dx = q[2] - q[0], dy = q[3] - q[1], L = Math.hypot(dx, dy); if (L < 1e-6) continue;
    const ux = dx / L, uy = dy / L, off = Math.abs((cx - q[0]) * uy - (cy - q[1]) * ux); if (off > tolC) continue;
    const t0 = (q[0] - cx) * ux + (q[1] - cy) * uy, t1 = t0 + L;   /* where its ends lie along itself, measured from the point nearest the middle */
    if (t0 <= -r * .9 && t1 >= r * .9) { if (L <= dpx * 1.8) across = true; continue; }
    if (off > dpx * .04) continue;
    /* a piece lying outside the circle on a line through its middle: gathered by direction (6 degrees) */
    const lo = Math.min(Math.abs(t0), Math.abs(t1)), hi = Math.max(Math.abs(t0), Math.abs(t1)); if (t0 * t1 < 0 || lo < r * .9 || lo > r + dpx * 3) continue;
    const sg = t0 > 0 ? 1 : -1, ang = Math.round((Math.atan2(uy * sg, ux * sg) * 180 / Math.PI + 360) % 360 / 6) % 60, g = ray.get(ang) || ray.set(ang, { len: 0, near: 1e9 }).get(ang);
    g.len += Math.min(hi, r + dpx * 3) - lo; g.near = Math.min(g.near, lo); }
  if (across) return 'קו ישר חוצה את העיגול דרך המרכז: סימון מפלס, חתך או הפניה, ולא שולחן עגול';
  /* the axis comes to the bubble from one side only: a floor joint or a line cut where the table hides it carries on beyond the other side */
  for (const [k, g] of ray) if (g.near <= r + tolC && g.len >= dpx * 1.2 && ![-1, 0, 1].some(d => { const o = ray.get((k + 30 + d + 60) % 60); return o && o.near <= r + tolC; })) return 'קו ארוך מגיע אל שפת העיגול ומכוון אל המרכז שלו: בועה של ציר או סימון, ולא שולחן עגול';
  return '';
}

/* ---------- stairs and ramps (v1.66.0, from the drawing-conventions study of 6 Dec 2026) ---------- */
/* an arrowhead (two short slanted legs) or a start dot (a small curve) at a point: the ends of a stair's walking line or of a ramp's arrow */
function arrowEnd(lines, mpp, x, y) {
  const r = .08 / mpp; let n = 0;
  for (const s of lines.sl || []) { const l = Math.hypot(s[2] - s[0], s[3] - s[1]) * mpp; if (l < .03 || l > .4) continue;
    if ((Math.hypot(s[0] - x, s[1] - y) < r || Math.hypot(s[2] - x, s[3] - y) < r) && ++n >= 2) return true; }
  return (lines.curves || []).some(c => c[3] && c[2] * mpp <= .25 && Math.hypot(c[0] - x, c[1] - y) < .12 / mpp);
}
/* a stair, however it is drawn (AutoCAD, Revit, ArchiCAD, by hand), is a "comb": parallel treads of one length (80–300 cm) at a steady going of 24–34 cm,
   their ends on the same two lines. A tread drawn twice (nosing and riser a few cm apart, or boxes sharing an edge) counts once.
   It is confirmed by any of: a walking line across three treads and more, ending in an arrowhead or starting at a dot; a slanted break line across the treads;
   UP / DN / עולה / יורד written in it. A box drawn against its first or last tread (the landing, up to 3 m) belongs to it.
   A comb of more than 24 treads, or crossed by three lines and more along its length, is a floor's tiling, not a stair.
   Returns [{ x0, y0, x1, y1, sure, n }] in drawing px */
export function stairZones(lines, mpp, rects = [], texts = null) {
  if (!lines || !mpp) return [];
  texts = texts || lines.texts || [];
  const px = m => m / mpp, out = [], sl = lines.sl || [], word = /^(up|dn|down|עולה|יורד|עלייה|ירידה)\b|\b(up|dn)\b/i;
  for (const hz of [true, false]) {
    /* hz: treads drawn horizontal, the flight runs up or down the sheet */
    const A = ((hz ? lines.hs : lines.vs) || []).filter(l => { const L = (l[2] - l[1]) * mpp; return L >= .8 && L <= 3; }).sort((p, q) => p[0] - q[0]);
    const P = (hz ? lines.vs : lines.hs) || [], tol = px(.06), used = new Uint8Array(A.length);
    for (let i = 0; i < A.length; i++) { if (used[i]) continue;
      const run = [A[i]], gaps = []; let last = A[i];
      for (let j = i + 1; j < A.length; j++) { const l = A[j], d = (l[0] - last[0]) * mpp; if (d > .36) break;
        if (Math.abs(l[1] - A[i][1]) > tol || Math.abs(l[2] - A[i][2]) > tol) continue;
        if (d < .05) { used[j] = 1; continue; }
        if (d < .235) continue;
        run.push(l); gaps.push(d); used[j] = 1; last = l; }
      if (run.length < 4) continue;
      /* the longest stretch of steady going */
      const g = [...gaps].sort((a, b) => a - b)[gaps.length >> 1]; if (g < .24 || g > .34) continue;
      let bs = 0, bl = 0; for (let s = 0; s < gaps.length;) { let e = s; while (e < gaps.length && Math.abs(gaps[e] - g) <= .025) e++; if (e - s > bl) { bl = e - s; bs = s; } s = Math.max(e, s + 1); }
      const T = run.slice(bs, bs + bl + 1), n = T.length; if (n < 4 || n > 24) continue;
      const a = Math.min(...T.map(l => l[1])), b = Math.max(...T.map(l => l[2])), p0 = T[0][0], p1 = T[n - 1][0], span = p1 - p0, inner = c => c > a + px(.1) && c < b - px(.1);
      /* tiling: three lines and more running the whole length of the comb, inside it */
      const along = P.filter(q => inner(q[0]) && Math.min(q[2], p1) - Math.max(q[1], p0) >= span * .8).map(q => q[0]).sort((u, v) => u - v).filter((c, k, C) => !k || c - C[k - 1] > px(.03));
      if (along.length >= 3) continue;
      /* the walking line: inside the comb, across three treads and more, an arrowhead or a dot at one of its ends */
      const walk = P.some(q => inner(q[0]) && Math.min(q[2], p1) - Math.max(q[1], p0) >= g / mpp * 2.5 && (hz ? arrowEnd(lines, mpp, q[0], q[1]) || arrowEnd(lines, mpp, q[0], q[2]) : arrowEnd(lines, mpp, q[1], q[0]) || arrowEnd(lines, mpp, q[2], q[0])));
      /* the break line: a slanted line across two treads, or two (a zigzag) across one each */
      let one = 0, brk = false;
      for (const s of sl) { const [sx0, sy0, sx1, sy1] = s, u0 = hz ? sy0 : sx0, u1 = hz ? sy1 : sx1, v0 = hz ? sx0 : sy0, v1 = hz ? sx1 : sy1;
        if (Math.max(u0, u1) < p0 || Math.min(u0, u1) > p1 || Math.max(v0, v1) < a || Math.min(v0, v1) > b || Math.hypot(sx1 - sx0, sy1 - sy0) * mpp < .1) continue;
        let k = 0; for (const t of T) { const c = t[0]; if ((u0 - c) * (u1 - c) >= 0) continue; const v = v0 + (v1 - v0) * (c - u0) / (u1 - u0); if (v > a && v < b) k++; }
        if (k >= 2 || (k >= 1 && ++one >= 2)) { brk = true; break; } }
      const m3 = px(.3), x0 = hz ? a : p0, x1 = hz ? b : p1, y0 = hz ? p0 : a, y1 = hz ? p1 : b;
      const txt = (texts || []).some(t => t[0] > x0 - m3 && t[0] < x1 + m3 && t[1] > y0 - m3 && t[1] < y1 + m3 && word.test(t[2] || ''));
      const sure = walk || brk || txt; if (n < 5 && !sure) continue;
      const z = { x0, y0, x1, y1, sure, n };
      /* the landing: a box drawn against the first or the last tread, as wide as the flight or wider, up to 3 m deep */
      for (const r of rects) { const rx0 = r.cx - r.w / 2, rx1 = r.cx + r.w / 2, ry0 = r.cy - r.h / 2, ry1 = r.cy + r.h / 2, lo = hz ? ry0 : rx0, hi = hz ? ry1 : rx1, c0 = hz ? rx0 : ry0, c1 = hz ? rx1 : ry1;
        if (Math.min(c1, b) - Math.max(c0, a) < (b - a) * .7 || (hi - lo) * mpp > 3 || (c1 - c0) * mpp > 6.5) continue;
        if (Math.abs(hi - p0) < px(.05)) { if (hz) z.y0 = Math.min(z.y0, lo); else z.x0 = Math.min(z.x0, lo); }
        else if (Math.abs(lo - p1) < px(.05)) { if (hz) z.y1 = Math.max(z.y1, hi); else z.x1 = Math.max(z.x1, hi); } }
      out.push(z); } }
  return out;
}
/* the stair zone a point stands in (with a margin in drawing px), or null */
export function inStair(zones, x, y, m = 0, sureOnly = false) {
  return (zones || []).find(z => (!sureOnly || z.sure) && x > z.x0 - m && x < z.x1 + m && y > z.y0 - m && y < z.y1 + m) || null;
}
/* a ramp: a long box with no treads, an arrow along it (a line over most of its length with an arrowhead or dot at an end) or its slope written in it (5%, 1:12) */
export function isRamp(lines, mpp, t, texts = []) {
  if (!lines) return false;
  const hz = t.ux === 1, A = (hz ? lines.hs : lines.vs) || [], lo = hz ? t.x0 : t.y0, hi = hz ? t.x1 : t.y1, e0 = hz ? t.y0 : t.x0, e1 = hz ? t.y1 : t.x1, g = .05 / mpp;
  const arrow = A.some(q => q[0] > e0 + g && q[0] < e1 - g && Math.min(q[2], hi) - Math.max(q[1], lo) >= (hi - lo) * .6 && q[1] >= lo - g && q[2] <= hi + g
    && (hz ? arrowEnd(lines, mpp, q[1], q[0]) || arrowEnd(lines, mpp, q[2], q[0]) : arrowEnd(lines, mpp, q[0], q[1]) || arrowEnd(lines, mpp, q[0], q[2])));
  if (arrow) return true;
  return (texts || []).some(q => q[0] > t.x0 && q[0] < t.x1 && q[1] > t.y0 && q[1] < t.y1 && (() => { const s = q[2] || '', p = s.match(/(\d+(?:\.\d+)?)\s*%/), r = s.match(/\b1\s*:\s*(\d{1,2})\b/);
    return (p && +p[1] >= 2 && +p[1] <= 12) || (r && +r[1] >= 8 && +r[1] <= 20); })());
}

/* ---------- chairs drawn without a single curve (v1.67.0, from the drawing-conventions study of 7 Dec 2026) ---------- */
/* Many block libraries, Revit at a coarse detail level and ArchiCAD at a small scale draw a chair as a nearly square box (38–80 cm, sides within 1:1.3)
   with a narrow strip along one side (the back), or along three (the back and the two arms). Such a box counts as a chair only where a chair stands:
   beyond a long edge of a desk or a meeting table, no further than 60 cm from it, with the back on the side away from the table. A box that touches the
   table or goes in under it needs all three strips (a drawer unit has one line, its front, and that faces the sitter). A box with writing in it is not a chair.
   Returns [{ cx, cy, w, h, t, s, al, gap, dep, wid }] : t the table, s the side of it (+1 | -1), in drawing px and metres */
export function boxChairs(rects, mpp, lines, tables) {
  if (!lines || !mpp || !tables || !tables.length) return [];
  const hs = lines.hs || [], vs = lines.vs || [], texts = lines.texts || [], tol = .02 / mpp, out = [];
  const thinBy = rects.filter(q => { const a = Math.min(q.w, q.h) * mpp; return a >= .03 && a <= .14; });
  for (const r of rects) {
    if (r.x) continue;
    const w = r.w * mpp, h = r.h * mpp, L = Math.max(w, h), S = Math.min(w, h); if (S < .38 || L > .8 || L / S > 1.3) continue;
    const x0 = r.cx - r.w / 2, x1 = r.cx + r.w / 2, y0 = r.cy - r.h / 2, y1 = r.cy + r.h / 2;
    if (texts.some(t => t[0] > x0 && t[0] < x1 && t[1] > y0 && t[1] < y1)) continue;
    /* a strip inside the box: a line parallel to a side, 3–14 cm in from it, along most of it. Or outside: a thin box lying against the side */
    const inner = (arr, c, sgn, lo, hi) => arr.some(l => { const d = (l[0] - c) * sgn * mpp; return d >= .03 && d <= .14 && l[1] >= lo - tol && l[2] <= hi + tol && Math.min(l[2], hi) - Math.max(l[1], lo) >= (hi - lo) * .6; });
    const outer = (hz, c, sgn, lo, hi) => thinBy.some(q => { if (q === r || (q.w >= q.h) !== hz) return false; const ql = hz ? q.cx - q.w / 2 : q.cy - q.h / 2, qh = hz ? q.cx + q.w / 2 : q.cy + q.h / 2, qc = hz ? q.cy : q.cx, th = (hz ? q.h : q.w) / 2;
      const len = qh - ql; return len >= (hi - lo) * .7 && len <= (hi - lo) * 1.3 && Math.min(qh, hi) - Math.max(ql, lo) >= (hi - lo) * .6 && Math.abs((qc - c) * sgn + th) < tol * 1.5; });
    const side = { top: inner(hs, y0, 1, x0, x1) || outer(true, y0, 1, x0, x1), bot: inner(hs, y1, -1, x0, x1) || outer(true, y1, -1, x0, x1), lef: inner(vs, x0, 1, y0, y1) || outer(false, x0, 1, y0, y1), rig: inner(vs, x1, -1, y0, y1) || outer(false, x1, -1, y0, y1) };
    const n = side.top + side.bot + side.lef + side.rig; if (n !== 1 && n !== 3) continue;
    const opp = { top: 'bot', bot: 'top', lef: 'rig', rig: 'lef' }, back = n === 1 ? Object.keys(side).find(k => side[k]) : opp[Object.keys(side).find(k => !side[k])];
    let best = null;
    for (const t of tables) { if (t.x0 === undefined) continue;
      const hz = t.ux === 1, a0 = hz ? t.x0 : t.y0, a1 = hz ? t.x1 : t.y1, e0 = hz ? t.y0 : t.x0, e1 = hz ? t.y1 : t.x1, ca = hz ? r.cx : r.cy, c0 = hz ? y0 : x0, c1 = hz ? y1 : x1;
      if (ca < a0 - .1 / mpp || ca > a1 + .1 / mpp) continue;
      const s = (hz ? r.cy : r.cx) > (e0 + e1) / 2 ? 1 : -1, gap = (s > 0 ? c0 - e1 : e0 - c1) * mpp; if (gap < -.25 || gap > .6) continue;
      if (back !== (hz ? (s > 0 ? 'bot' : 'top') : (s > 0 ? 'rig' : 'lef'))) continue;
      if (gap < .03 && n !== 3) continue;
      if (!best || gap < best.gap) best = { cx: r.cx, cy: r.cy, w: r.w, h: r.h, t, s, gap, al: (ca - (a0 + a1) / 2) * mpp, dep: (c1 - c0) * mpp, wid: (hz ? r.w : r.h) * mpp }; }
    if (best && !out.some(o => Math.hypot(o.cx - best.cx, o.cy - best.cy) * mpp < .2)) out.push(best);
  }
  return out;
}
/* each such chair as four "curved pieces" standing where it stands, so that everything that reads chairs from curves (which side of a desk is sat at,
   one chair facing two, chairs round a meeting table, furniture only where chairs are drawn) counts it like a chair drawn with arcs */
export function seatPieces(seats, mpp) {
  const out = [];
  for (const c of seats) { const t = c.t, nx = -t.uy * c.s, ny = t.ux * c.s, edge = t.S / 2;
    for (const a of [-.45, .45]) for (const d of [Math.max(c.gap + c.dep * .25, .08), Math.max(c.gap + c.dep * .75, .3)]) { const al = c.al + a * c.wid, ac = edge + d;
      out.push([t.cx + (t.ux * al + nx * ac) / mpp, t.cy + (t.uy * al + ny * ac) / mpp, .2 / mpp, 1]); } }
  return out;
}

/* sort the PDF's rectangles by size and shape: desks, meeting tables, returns (given to the desk they touch) and X cabinets.
   Every find carries st: 'ok' (exact standard size) or 'check' (something is unclear, with the reason in why) */
/* the sheet's title block: a column (or a row) of boxes of one width stacked along the edge of the sheet, holding the architect's details, the scale and the revisions.
   Returns the bands [x0, y0, x1, y1] that hold it; nothing inside them is furniture */
/* ---------- partitions: a room's wall or a desk's screen (v1.78.0, from the drawing-conventions study of 8 Dec 2026) ---------- */
/* the doors of the drawing: large curved pieces, 55–125 cm, standing alone or as a pair (three and more within 1.3 m are the chairs round a table) */
export function doorArcs(lines, mpp, stairs = []) {
  if (!lines || !lines.curves || !mpp) return [];
  const d = lines.curves.filter(c => c[3] && c[2] * mpp >= .55 && c[2] * mpp <= 1.25 && !inStair(stairs, c[0], c[1], 0, true));
  return d.filter(c => d.filter(o => o !== c && Math.hypot(o[0] - c[0], o[1] - c[1]) * mpp < 1.3).length < 2);
}
/* ---------- doors and windows (v1.86.0, from the drawing-conventions study of 14 Dec 2026) ---------- */
/* An open line that is a quarter of a circle: it fills a square box, starts and ends at two opposite corners of it, and every point of it is one radius away
   from one of the two other corners. That corner is the hinge. Returns [hx, hy], or null (an arch, a half circle, an oval, a wavy line, a closed shape) */
export function quarterArc(f) {
  if (!f || f.length < 4) return null;
  const xs = f.map(q => q[0]), ys = f.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), w = x1 - x0, h = y1 - y0, R = (w + h) / 2;
  if (R < 2 || Math.abs(w - h) > R * .12) return null;
  const a = f[0], z = f[f.length - 1], t = R * .1, at = (p, x, y) => Math.abs(p[0] - x) < t && Math.abs(p[1] - y) < t;
  const d1 = (at(a, x0, y0) && at(z, x1, y1)) || (at(a, x1, y1) && at(z, x0, y0)), d2 = (at(a, x1, y0) && at(z, x0, y1)) || (at(a, x0, y1) && at(z, x1, y0));
  if (!d1 && !d2) return null;
  for (const c of d1 ? [[x1, y0], [x0, y1]] : [[x0, y0], [x1, y1]]) if (f.every(p => Math.abs(Math.hypot(p[0] - c[0], p[1] - c[1]) - R) < R * .08)) return c;
  return null;
}
/* The swings of the drawing: quarter circles of 28–125 cm (a door's leaf, the small leaf of a double door, a cupboard's or a locker's door, a casement).
   A swing is not a chair. Quarter circles turning on one and the same point are the quarters of a circle or of a half circle (a round chair, a round table,
   a door swinging both ways) and are left as they were */
export function swingArcs(curves, mpp) {
  if (!curves || !mpp) return [];
  const q = curves.filter(c => c[3] && c[5] && c[2] * mpp >= .28 && c[2] * mpp <= 1.25), all = curves.filter(c => c[3] && c[5]);
  return q.filter(c => !all.some(o => o !== c && Math.hypot(o[6] - c[6], o[7] - c[7]) * mpp < .04 + .08 * c[2] * mpp));
}
/* A window or a glazed front standing in a wall, read from the lines alone: the thin line b is one of three and more parallel lines that all run from jamb to jamb
   (each ends within 12 cm of b's ends), 9.5–40 cm from the first to the last (a wall's thickness; a desk's screen is 9 cm at most) and no more than 20 cm apart.
   Lines lying in or on a piece of furniture (boxes: { x0, y0, x1, y1 }) are its own edges and are not counted; a wall's face running on past the ends is not counted either.
   Returns the number of lines (3: maybe, 4 and more: a window), or 0 */
export function windowLines(lines, mpp, b, boxes = []) {
  if (!lines || !mpp || !lines.hs || !lines.vs) return 0;
  const hz = b.x1 - b.x0 >= b.y1 - b.y0, lo = hz ? b.x0 : b.y0, hi = hz ? b.x1 : b.y1, mid = hz ? (b.y0 + b.y1) / 2 : (b.x0 + b.x1) / 2, e = .12 / mpp, g = .01 / mpp;
  const inBox = (p, a, z) => boxes.some(o => { const o0 = hz ? o.y0 : o.x0, o1 = hz ? o.y1 : o.x1, l0 = hz ? o.x0 : o.y0, l1 = hz ? o.x1 : o.y1; return p > o0 - g && p < o1 + g && Math.min(z, l1) - Math.max(a, l0) > (z - a) * .5; });
  const ps = (hz ? lines.hs : lines.vs).filter(l => Math.abs(l[0] - mid) * mpp <= .45 && Math.abs(l[1] - lo) < e && Math.abs(l[2] - hi) < e && !inBox(l[0], l[1], l[2])).map(l => l[0]).sort((x, y) => x - y);
  const u = ps.filter((v, i) => !i || v - ps[i - 1] > .008 / mpp); if (u.length < 3) return 0;
  /* the run of lines around b itself, each no more than 20 cm from the next */
  let i0 = 0, bd = Infinity; u.forEach((v, i) => { const d = Math.abs(v - mid); if (d < bd) { bd = d; i0 = i; } });
  if (bd * mpp > .06) return 0;
  let a = i0, z = i0; while (a > 0 && (u[a] - u[a - 1]) * mpp <= .2) a--; while (z < u.length - 1 && (u[z + 1] - u[z]) * mpp <= .2) z++;
  const span = (u[z] - u[a]) * mpp, n = z - a + 1;
  return n >= 3 && span >= .095 && span <= .4 ? n : 0;
}
/* a door and a thin line (b: { x0, y0, x1, y1 } in drawing px). A door's quarter circle sits with one side on the wall it stands in, so its middle is half its size away from that line.
   'in': the door stands in the line itself, which stops at the opening (within 25 cm of the line's end): only a room's wall has a door in it, a desk's screen never.
   'by': the door's box lies alongside the line (the leaf opens against it, or the line runs on across the opening): not clear. '': no door */
export function doorAt(doors, mpp, b) {
  const hz = b.x1 - b.x0 >= b.y1 - b.y0, lo = hz ? b.x0 : b.y0, hi = hz ? b.x1 : b.y1, mid = hz ? (b.y0 + b.y1) / 2 : (b.x0 + b.x1) / 2, th = (hz ? b.y1 - b.y0 : b.x1 - b.x0) / 2;
  let res = '';
  for (const c of doors || []) { const R = c[2], al = hz ? c[0] : c[1], ac = Math.abs((hz ? c[1] : c[0]) - mid);
    if (Math.abs(ac - R / 2) > th + .12 / mpp) continue;
    const d0 = al - R / 2, d1 = al + R / 2, ov = Math.min(hi, d1) - Math.max(lo, d0);
    if (ov >= R * .3) { res = res || 'by'; continue; }
    if (Math.max(d0 - hi, lo - d1) <= .25 / mpp) return 'in'; }
  return res;
}
/* a height written beside a partition: H=120, H 150, "גובה 150" (also when the PDF holds the Hebrew back to front), in cm or in mm.
   90–219 cm is a partial height; 220 and more, "full height", "עד התקרה" or "גובה מלא" is a room's wall. Anything else is not a height note */
export function heightNote(str) {
  const s = String(str || '');
  if (/full\s*height|עד\s*ה?תקרה|גובה\s*מלא|הרקתה?\s*דע|אלמ\s*הבוג/i.test(s)) return { full: true };
  const m = s.match(/(?:^|[^a-z\d])h\s*[=:\-]?\s*(\d{2,4})(?![\d.,])/i) || s.match(/(?:גובה|הבוג)\s*[=:\-]?\s*(\d{2,4})(?![\d.,])/) || s.match(/(?:^|[^\d.,])(\d{2,4})\s*[=:\-]?\s*(?:גובה|הבוג)/);
  if (!m) return null; let v = +m[1]; if (v >= 600) v /= 10;
  if (v < 90 || v > 400) return null;
  return v >= 220 ? { full: true, h: v } : { h: v };
}
/* each height note goes to the nearest thin line within 60 cm of where it is written. A note written in a cabinet or right beside one is the cabinet's (H210, a tall cabinet),
   one written inside a table is the table's; a note nearer to a cabinet than to the line is left alone. Sets p.note = { h | full } on the boxes of parts */
export function partNotes(texts, mpp, parts, cabs = [], tables = []) {
  const box = o => o.x0 !== undefined ? o : { x0: o.cx - (o.ux ? o.L : o.S) / 2 / mpp, x1: o.cx + (o.ux ? o.L : o.S) / 2 / mpp, y0: o.cy - (o.ux ? o.S : o.L) / 2 / mpp, y1: o.cy + (o.ux ? o.S : o.L) / 2 / mpp };
  for (const t of texts || []) { const n = heightNote(t[2]); if (!n) continue;
    const dist = o => { const b = box(o), dx = Math.max(b.x0 - t[0], 0, t[0] - b.x1), dy = Math.max(b.y0 - t[1], 0, t[1] - b.y1); return Math.hypot(dx, dy) * mpp; };
    if (cabs.some(c => dist(c) < .1) || tables.some(c => dist(c) === 0)) continue;
    let best = null, bd = .6; for (const p of parts) { const d = dist(p); if (d < bd) { bd = d; best = p; } }
    if (!best || cabs.some(c => dist(c) <= bd) || (best.note && best.note.d <= bd)) continue;
    best.note = { ...n, d: bd }; }
  return parts;
}
export function titleBands(rects, mpp = 0, lines = null) {
  if (rects.length < 8) return edgeStrips(lines).concat(scaleBars(rects, lines && lines.texts));
  const X0 = Math.min(...rects.map(r => r.cx - r.w / 2)), X1 = Math.max(...rects.map(r => r.cx + r.w / 2)), Y0 = Math.min(...rects.map(r => r.cy - r.h / 2)), Y1 = Math.max(...rects.map(r => r.cy + r.h / 2)), W = X1 - X0, H = Y1 - Y0, out = [];
  for (const hz of [false, true]) {
    const lo = r => hz ? r.cy - r.h / 2 : r.cx - r.w / 2, hi = r => hz ? r.cy + r.h / 2 : r.cx + r.w / 2, len = r => hz ? r.w : r.h, span = hz ? W : H, cross = hz ? H : W, c0 = hz ? Y0 : X0;
    const tol = cross * .004, g = new Map();
    rects.forEach(r => { if (hi(r) - lo(r) < cross * .065 || hi(r) - lo(r) > cross * .3) return; const k = Math.round(lo(r) / tol / 2) + ',' + Math.round(hi(r) / tol / 2); (g.get(k) || g.set(k, []).get(k)).push(r); });
    for (const list of g.values()) { if (list.length < 4) continue;
      const a = Math.min(...list.map(lo)), b = Math.max(...list.map(hi)), tot = list.reduce((k, r) => k + len(r), 0);
      const ls = list.map(len); if (Math.max(...ls) < Math.min(...ls) * 1.3) continue;   /* its boxes differ in size; a row of equal desks does not count */
      if (tot < span * .25) continue;                                           /* the boxes together cover a good part of the sheet's side */
      if (a - c0 > cross * .12 && c0 + cross - b > cross * .12) continue;       /* and stand at its edge */
      const m = cross * .01; out.push(hz ? [X0 - 1, a - m, X1 + 1, b + m] : [a - m, Y0 - 1, b + m, Y1 + 1]); }
  }
  return out.concat(gridTables(rects, mpp), edgeStrips(lines), scaleBars(rects, lines && lines.texts));
}
/* the title strip of a sheet: the sheet's frame is drawn with lines running its whole length, and the strip that holds the architect's details, the scale and the
   building's name is closed by one more line of the very same length, close to one of the frame's sides. Lines of one extent, three and more: the outer two are the frame,
   and one lying within 18% of a side closes a strip there. Returns the strips; nothing inside is furniture (owner's rule, sweeping) */
export function edgeStrips(lines) {
  if (!lines) return []; const out = [];
  for (const hz of [true, false]) { const A = (hz ? lines.hs : lines.vs) || []; if (A.length < 3) continue;
    const far = Math.max(...A.map(l => l[2])) - Math.min(...A.map(l => l[1])); if (!(far > 0)) continue;
    const long = A.filter(l => l[2] - l[1] >= far * .75), tol = far * .012, used = new Set();
    for (const l of long) { if (used.has(l)) continue; const g = long.filter(o => Math.abs(o[1] - l[1]) < tol && Math.abs(o[2] - l[2]) < tol); g.forEach(o => used.add(o)); if (g.length < 3) continue;
      const ps = g.map(o => o[0]).sort((a, b) => a - b), p0 = ps[0], p1 = ps[ps.length - 1], H = p1 - p0; if (H < far * .2) continue;
      const lo = ps.filter(v => v - p0 > H * .02 && v - p0 < H * .18), hi = ps.filter(v => p1 - v > H * .02 && p1 - v < H * .18);
      if (lo.length) { const v = Math.max(...lo); out.push(hz ? [l[1] - 2, p0 - 2, l[2] + 2, v + 1] : [p0 - 2, l[1] - 2, v + 1, l[2] + 2]); }
      if (hi.length) { const v = Math.min(...hi); out.push(hz ? [l[1] - 2, v - 1, l[2] + 2, p1 + 2] : [v - 1, l[1] - 2, p1 + 2, l[2] + 2]); } } }
  return out;
}
/* a ruled table anywhere on the sheet (the title block in a corner, a legend, a schedule of doors): six boxes and more standing edge to edge in rows and in columns,
   of differing sizes, filling their common rectangle. Furniture does not tile like that: desks in a group are of one size, and most of a table's cells are not desk-sized.
   Returns [x0, y0, x1, y1] of each table with a small margin; nothing inside is furniture (owner's rule, sweeping) */
export function gridTables(rects, mpp = 0) {
  const R0 = rects.filter(r => !r.x && r.w > 3 && r.h > 3).map(r => ({ x0: r.cx - r.w / 2, x1: r.cx + r.w / 2, y0: r.cy - r.h / 2, y1: r.cy + r.h / 2, w: r.w, h: r.h }));
  /* only the innermost boxes count: a table's cells hold no other box, while a desk holds its tag or the drawer unit under it. (The cells' rows, columns and frame, read as larger boxes, are set aside the same way) */
  const R = R0.filter(a => !R0.some(b => b !== a && b.w * b.h < a.w * a.h * .9 && (b.x0 + b.x1) / 2 > a.x0 && (b.x0 + b.x1) / 2 < a.x1 && (b.y0 + b.y1) / 2 > a.y0 && (b.y0 + b.y1) / 2 < a.y1)), n = R.length; if (n < 6 || n > 4000) return [];
  const par = R.map((_, i) => i), find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  const ov = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0), ed = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = R[i], b = R[j], t = Math.max(1.5, Math.min(a.w, a.h, b.w, b.h) * .06);
    const side = (Math.abs(a.x1 - b.x0) < t || Math.abs(b.x1 - a.x0) < t) && ov(a.y0, a.y1, b.y0, b.y1) > Math.min(a.h, b.h) * .6;
    const top = (Math.abs(a.y1 - b.y0) < t || Math.abs(b.y1 - a.y0) < t) && ov(a.x0, a.x1, b.x0, b.x1) > Math.min(a.w, b.w) * .6;
    if (side || top) { par[find(i)] = find(j); ed.push([i, side ? 0 : 1]); } }
  const g = new Map(); R.forEach((r, i) => { const k = find(i); (g.get(k) || g.set(k, []).get(k)).push(r); });
  const nb = new Map(); ed.forEach(([i, t]) => { const k = find(i), v = nb.get(k) || nb.set(k, [0, 0]).get(k); v[t]++; });   /* neighbours side by side, and one above the other: a table has both; a row of windows has one */
  const out = [];
  for (const [gk, L] of g) { if (L.length < 8) continue; const v = nb.get(gk) || [0, 0]; if (v[0] < 2 || v[1] < 2) continue;
    const x0 = Math.min(...L.map(r => r.x0)), x1 = Math.max(...L.map(r => r.x1)), y0 = Math.min(...L.map(r => r.y0)), y1 = Math.max(...L.map(r => r.y1));
    const q = v => Math.round(v / 3), cols = new Set(L.map(r => q(r.x0))).size, rows = new Set(L.map(r => q(r.y0))).size; if (cols < 2 || rows < 3) continue;   /* three rows and more: a row of cabinets with a strip above it is not a table */
    const ar = L.map(r => r.w * r.h); if (Math.max(...ar) < Math.min(...ar) * 1.3) continue;
    if (ar.reduce((a, b) => a + b, 0) < (x1 - x0) * (y1 - y0) * .9) continue;
    if (mpp) { const dk = L.filter(r => { const a = Math.max(r.w, r.h) * mpp, b = Math.min(r.w, r.h) * mpp; return a >= 1 && a <= 2.05 && b >= .55 && b <= .92; }).length; if (dk >= L.length * .4) continue; }
    const m = Math.max(4, (x1 - x0) * .02); out.push([x0 - m, y0 - m, x1 + m, y1 + m]); }
  return out;
}
/* ---------- the floor's own pattern (v1.94.0, from the drawing-conventions study of 21 Dec 2026) ---------- */
/* a paved field: boxes of one size standing edge to edge in rows, three rows and more with three and more boxes in each, the rows lying one against the other
   (in line, or shifted as bricks are). That is how floor tiles, carpet tiles, raised-floor panels and ceiling tiles are drawn when each is a box of its own, and
   large tiles come at the very sizes of desks (120/60, 150/75, 180/90). Furniture never stands like that: a box in the middle of such a field cannot be reached,
   benches are two rows deep, and a wall of cupboards or of lockers is one. The cut tiles at the field's edge go with it: a box smaller than the tile that lies
   against a tile of the field and keeps one of the tile's two sizes. A box with a diagonal or an X is never taken as a cut tile. B: [{ x0, y0, x1, y1, k? }] (k: never a cut tile). Returns a flag for each box: true when it is a tile */
export function tileCells(B, k = .06) {
  const n = B.length, flag = new Array(n).fill(false), fid = new Array(n).fill(-1), fields = []; if (n < 9 || n > 6000) return flag;
  const groups = [];
  B.forEach((b, i) => { const w = b.x1 - b.x0, h = b.y1 - b.y0; if (!(w > 3 && h > 3)) return;
    const g = groups.find(q => Math.abs(q.w - w) <= Math.max(1, q.w * .03) && Math.abs(q.h - h) <= Math.max(1, q.h * .03)); if (g) g.m.push(i); else groups.push({ w, h, m: [i] }); });
  const ov = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);
  for (const g of groups) { const M = g.m, m = M.length; if (m < 9) continue; const t = Math.max(1.5, Math.min(g.w, g.h) * k);
    for (const sw of [false, true]) {   /* rows lying along x, then rows standing along y */
      const R = M.map(i => sw ? { x0: B[i].y0, x1: B[i].y1, y0: B[i].x0, y1: B[i].x1 } : B[i]), w = sw ? g.h : g.w;
      const pa = M.map((_, i) => i), pr = M.map((_, i) => i), find = (p, i) => { while (p[i] !== i) i = p[i] = p[p[i]]; return i; };
      for (let i = 0; i < m; i++) for (let j = i + 1; j < m; j++) { const a = R[i], b = R[j];
        const side = (Math.abs(a.x1 - b.x0) < t || Math.abs(b.x1 - a.x0) < t) && Math.abs(a.y0 - b.y0) < t;
        const top = !side && (Math.abs(a.y1 - b.y0) < t || Math.abs(b.y1 - a.y0) < t) && ov(a.x0, a.x1, b.x0, b.x1) > w * .2;
        if (side) pr[find(pr, i)] = find(pr, j); if (side || top) pa[find(pa, i)] = find(pa, j); }
      const run = new Map(); for (let i = 0; i < m; i++) { const r = find(pr, i); run.set(r, (run.get(r) || 0) + 1); }
      const comp = new Map(); for (let i = 0; i < m; i++) { const c = find(pa, i); (comp.get(c) || comp.set(c, { m: [], rows: new Set() }).get(c)).m.push(i); const r = find(pr, i); if (run.get(r) >= 3) comp.get(c).rows.add(r); }
      for (const c of comp.values()) { if (c.m.length < 9 || c.rows.size < 3) continue; const id = fields.push({ w: g.w, h: g.h, t }) - 1; c.m.forEach(i => { if (!flag[M[i]]) { flag[M[i]] = true; fid[M[i]] = id; } }); }
    } }
  if (!fields.length) return flag;
  /* the cut tiles at the field's edge */
  const add = [];
  for (let i = 0; i < n; i++) { if (flag[i] || B[i].k) continue; const c = B[i], cw = c.x1 - c.x0, ch = c.y1 - c.y0; if (!(cw > 3 && ch > 3)) continue;
    for (let j = 0; j < n; j++) { if (!flag[j]) continue; const f = B[j], F = fields[fid[j]], t = F.t; if (cw > F.w + t || ch > F.h + t || cw * ch > F.w * F.h * .97) continue;
      if (Math.abs(cw - F.w) >= t && Math.abs(ch - F.h) >= t) continue;
      const side = (Math.abs(c.x1 - f.x0) < t || Math.abs(f.x1 - c.x0) < t) && ov(c.y0, c.y1, f.y0, f.y1) > Math.min(ch, f.y1 - f.y0) * .5;
      const top = (Math.abs(c.y1 - f.y0) < t || Math.abs(f.y1 - c.y0) < t) && ov(c.x0, c.x1, f.x0, f.x1) > Math.min(cw, f.x1 - f.x0) * .5;
      if (side || top) { add.push(i); break; } } }
  add.forEach(i => { flag[i] = true; });
  return flag;
}
/* ---------- the sheet's own furniture: the graphic scale and the written scales (v1.91.0, from the drawing-conventions study of 19 Dec 2026) ---------- */
/* a graphic scale: a thin bar of boxes (black and white in turn, in one row or in two) with numbers written along it, the first of them 0, each number standing at the
   end of a box, and the numbers growing in step with the distance from the 0. At 1:100 its boxes come out 50-200 cm long and 10-30 cm deep, like a row of low cabinets
   or a coloured partition. texts: [x, y, str, midx, midy, len, height]. Returns the bands [x0, y0, x1, y1] that hold each bar (nothing inside is furniture), each with
   k (px for one unit of the numbers) and u (metres in one unit, when a unit is written beside the bar; else 0) */
const BAR_UNITS = [[/^(?:mm|מ["״]מ|ממ)\.?$/i, .001], [/^(?:cm|ס["״]מ|מ["״]ס|סמ)\.?$/i, .01], [/^(?:m|mt|mtr|meters?|metres?|מ['׳]?|['׳]מ|מטר|מטרים|רטמ)\.?$/i, 1]];
const barUnit = str => { const k = BAR_UNITS.find(q => q[0].test(String(str || '').trim())); return k ? k[1] : 0; };
export function scaleBars(rects, texts) {
  const out = []; if (!texts || texts.length < 3 || !rects || rects.length < 2) return out;
  const T = [], U = [];
  for (const t of texts) { const str = String(t[2] || '').trim(), x = t[3] !== undefined ? t[3] : t[0], y = t[4] !== undefined ? t[4] : t[1], fh = t[6] || 0, w = t[5] || 0;
    const u0 = barUnit(str); if (u0) { U.push({ x, y, u: u0 }); continue; }
    const m = /^(\d{1,4}(?:[.,]\d{1,2})?)\s*([^\d\s.,].*)?$/.exec(str); if (!m) continue;
    let u = 0; if (m[2]) { u = barUnit(m[2]); if (!u) continue; }
    T.push({ x, y, v: +m[1].replace(',', '.'), u, fh, w: m[2] ? w : 0 }); }
  const B = rects.map(r => ({ x0: r.cx - r.w / 2, x1: r.cx + r.w / 2, y0: r.cy - r.h / 2, y1: r.cy + r.h / 2, h: r.h, cy: r.cy }));
  for (const z of T) { if (z.v !== 0) continue;
    const fh = z.fh || 0, row = T.filter(t => t !== z && t.v > 0 && t.x > z.x && Math.abs(t.y - z.y) <= Math.max(2, fh * .6)).sort((a, b) => a.x - b.x);
    if (row.length < 2) continue;
    /* the numbers grow with the distance: one pitch (px for a unit) fits them all */
    const plain = row.filter(t => !t.w), ks = (plain.length ? plain : row).map(t => (t.x - z.x) / t.v).sort((a, b) => a - b), k = ks[ks.length >> 1];
    const span = row[row.length - 1].x - z.x, tol = Math.max(2.5, span * .04); if (!(k > 0) || span < 20) continue;
    let ok = true; for (let i = 0; i < row.length; i++) { const t = row[i]; if (i && t.v <= row[i - 1].v) { ok = false; break; } if (Math.abs(t.x - z.x - k * t.v) > tol + t.w / 2) { ok = false; break; } }
    if (!ok) continue;
    /* the bar itself: thin boxes of one depth beside the row of numbers, whose ends stand where the numbers do */
    const reach = Math.max(fh * 3.5, span * .1), marks = [z.x].concat(row.map(t => z.x + k * t.v));
    const near = B.filter(b => b.h <= span * .08 && b.x1 - b.x0 >= b.h * .8 && b.x0 > z.x - tol * 2 && b.x1 < marks[marks.length - 1] + tol * 2 && Math.abs(b.cy - z.y) <= reach + b.h);
    if (near.length < 2) continue;
    const hs = near.map(b => b.h).sort((a, b) => a - b), hm = hs[hs.length >> 1], bar = near.filter(b => Math.abs(b.h - hm) <= Math.max(1.5, hm * .2));
    if (bar.length < 2) continue;
    const y0 = Math.min(...bar.map(b => b.y0)), y1 = Math.max(...bar.map(b => b.y1)); if (y1 - y0 > hm * 2.4) continue;          /* one row or two, touching */
    const hit = marks.filter(mx => bar.some(b => Math.abs(b.x0 - mx) <= tol || Math.abs(b.x1 - mx) <= tol)).length; if (hit < 2 || hit < marks.length * .5) continue;
    /* the small divisions drawn to the left of the 0 (one more step of the bar at most) belong to it too */
    const ext = B.filter(b => Math.abs(b.h - hm) <= Math.max(1.5, hm * .2) && b.y0 >= y0 - 1.5 && b.y1 <= y1 + 1.5 && b.x1 <= z.x + tol && b.x0 >= z.x - span * .35);
    const bx0 = Math.min(z.x, ...bar.map(b => b.x0), ...ext.map(b => b.x0)), bx1 = Math.max(marks[marks.length - 1], ...bar.map(b => b.x1));
    if (out.some(o => bx0 < o[2] && bx1 > o[0] && y0 < o[3] && y1 > o[1])) continue;
    let u = (row.find(t => t.u) || {}).u || 0; if (!u) { const q = U.filter(t => t.x > bx0 - span * .3 && t.x < bx1 + span * .3 && Math.abs(t.y - z.y) <= reach + hm * 2); if (q.length && q.every(t => t.u === q[0].u)) u = q[0].u; }
    const mg = Math.max(2, fh * .6, hm * .5), b = [bx0 - mg, Math.min(y0, z.y - fh) - mg, bx1 + mg, Math.max(y1, z.y) + mg]; b.k = k; b.u = u; out.push(b); }
  return out;
}
/* the drawing's scale from its graphic scale: only when a unit is written beside the bar, and every bar on the sheet says the same. sh: pdfShapes() output read at
   s pixels per point. Returns the ratio (50 for 1:50; a standard ratio when within 2.5% of one, else the measured one, for a sheet printed reduced) or 0 */
export function scaleFromBar(sh, s) {
  const STD = [10, 20, 25, 40, 50, 75, 80, 100, 125, 150, 200, 250, 500];
  const rs = scaleBars(sh.rects || [], sh.texts || []).filter(b => b.u && b.k > 0).map(b => (b.u / b.k) / (.0254 / 72 / s)); if (!rs.length) return 0;
  const lo = Math.min(...rs), hi = Math.max(...rs); if (hi > lo * 1.03 || lo < 10 || hi > 500) return 0;
  const r = (lo + hi) / 2, k = STD.find(q => Math.abs(r - q) / q < .025); return k || Math.round(r);
}
/* the scales written on the sheet ("1:50", "1 : 50", "קנ"מ 1:100"). A sheet may carry several: the plan's, a detail's, and "as indicated" in the title block.
   The one written most often wins; when two are written as often, the plan's is the smaller drawing scale of them (the larger number): details are drawn larger than plans.
   strs: the sheet's writing, piece by piece. Returns { r, all } (r: 50 for 1:50, or 0; all: every ratio written, ascending) */
export function writtenScale(strs) {
  const txt = (strs || []).map(v => String(v || '')).join(' '), re = /(?:^|[^\d:׃.\/])1\s*[:׃]\s*(20|25|50|75|100|125|150|200|250)(?![.:׃]\d|\d)/g, cnt = new Map(); let m;
  while ((m = re.exec(txt))) { cnt.set(+m[1], (cnt.get(+m[1]) || 0) + 1); re.lastIndex = m.index + m[0].length - 1; }
  const all = [...cnt.keys()].sort((a, b) => a - b); if (!all.length) return { r: 0, all };
  const top = Math.max(...cnt.values()); return { r: Math.max(...all.filter(v => cnt.get(v) === top)), all };
}
/* the drawing's scale from its own dimensions: a written number (cm) beside a line of matching direction gives a ratio; the standard ratio most of them agree on wins.
   sh: pdfShapes() output read at s pixels per point. Returns the ratio (50 for 1:50) or 0 */
export function scaleFromDims(sh, s) {
  const STD = [10, 20, 25, 40, 50, 75, 80, 100, 125, 150, 200], votes = new Map(), near = 16 * s;
  const lines = sh.hs.map(([y, a, b]) => [(a + b) / 2, y, b - a]).concat(sh.vs.map(([x, a, b]) => [x, (a + b) / 2, b - a])).filter(l => l[2] > 12 * s);
  for (const t of sh.texts || []) { if (!/^\d{2,4}$/.test(t[2] || '')) continue; const v = +t[2]; if (v < 30 || v > 2000) continue; const seen = new Set();
    for (const l of lines) { if (Math.abs(l[0] - t[0]) > near + l[2] * .12 || Math.abs(l[1] - t[1]) > near + l[2] * .12) continue;
      const r = v / (l[2] / s / 72 * 2.54), k = STD.find(q => Math.abs(r - q) / q < .025); if (k && !seen.has(k)) { seen.add(k); votes.set(k, (votes.get(k) || 0) + 1); } } }
  const top = [...votes.entries()].sort((a, b) => b[1] - a[1]); if (!top.length || top[0][1] < 4 || (top[1] && top[0][1] < top[1][1] * 1.6)) return 0;
  return top[0][0];
}
/* ---------- structure and services, not furniture (v1.80.0, from the drawing-conventions study of 9 Dec 2026) ---------- */
/* a word that names a shaft, a service cupboard, a lift, a column or a light fitting. Whole words only ("פיר" and not "פירוט"); Hebrew may be stored back to front in the PDF */
const SVC_HE = ['פיר', 'פירים', 'חשמל', 'תקשורת', 'כיבוי', 'הידרנט', 'מעלית', 'אוורור', 'איוורור', 'מיזוג', 'עמוד', 'תאורה', 'מפזר', 'גריל', 'ספרינקלר', 'מתז', 'גלאי'];
const SVC_RE = [new RegExp('(?:^|[^א-ת])ה?(?:' + SVC_HE.join('|') + ')(?![א-ת])'), new RegExp('(?:^|[^א-ת])(?:' + SVC_HE.map(w => [...w].reverse().join('')).join('|') + ')ה?(?![א-ת])'),
  /(?:^|[^a-z])(?:shaft|duct|riser|void|open\s*to\s*below|elec(?:trical)?|f\.?h\.?[cr]\.?|hydrant|lift|elevator|column|led|luminaire|troffer|downlight|light(?:ing)?\s*(?:fixture|fitting|panel)s?|(?:air\s*)?diffuser|(?:return|supply|exhaust)\s*(?:air\s*)?grille|sprinkler|access\s*(?:panel|hatch)|smoke\s*det(?:ector)?)(?![a-z])/i];
export function serviceWord(str) { const s = String(str || ''); return SVC_RE.some(r => r.test(s)); }
/* a box filled with hatching: eight and more straight slanted strokes of one lean, each lying wholly inside the box and at least 0.6 of its depth long, spread along five sixths of its length.
   This is how a cut column, a piece of wall or a shaft is filled. A floor pattern running under a desk has its ends outside the box; a chair's strokes are short; an X is two strokes */
export function hatchIn(sl, mpp, b) {
  if (!sl || !sl.length) return false;
  const g = .015 / mpp, hz = b.ux, a0 = hz ? b.x0 : b.y0, len = (hz ? b.x1 : b.y1) - a0, minL = b.S * .6 / mpp, n = [0, 0], bins = [new Set(), new Set()];
  for (const q of sl) { if (q[0] < b.x0 - g || q[0] > b.x1 + g || q[2] < b.x0 - g || q[2] > b.x1 + g || q[1] < b.y0 - g || q[1] > b.y1 + g || q[3] < b.y0 - g || q[3] > b.y1 + g) continue;
    if (Math.hypot(q[2] - q[0], q[3] - q[1]) < minL) continue;
    const k = (q[2] - q[0]) * (q[3] - q[1]) > 0 ? 0 : 1; n[k]++; bins[k].add(Math.max(0, Math.min(5, Math.floor(((hz ? q[0] + q[2] : q[1] + q[3]) / 2 - a0) / len * 6)))); }
  return [0, 1].some(k => n[k] >= 8 && bins[k].size >= 5);
}
/* why a box is structure or a service and not furniture: hatching inside it, or a service word written in it. '' when nothing says so */
export function structWhy(b, mpp, lines) {
  if (!lines || b.x0 === undefined) return '';
  if (hatchIn(lines.sl, mpp, b)) return 'התיבה ממולאת בקווקוו: עמוד, קטע קיר או פיר, ולא רהיט';
  const g = .02 / mpp, t = (lines.texts || []).find(q => q[0] > b.x0 - g && q[0] < b.x1 + g && q[1] > b.y0 - g && q[1] < b.y1 + g && serviceWord(q[2]));
  return t ? `כתוב בתוך התיבה "${t[2]}": פיר, ארון שירות, עמוד או גוף תאורה, ולא רהיט` : '';
}
/* ---------- cabinets and storage (v1.82.0, from the drawing-conventions study of 10 Dec 2026) ---------- */
/* a wall of cupboards drawn as a row of boxes standing side by side, each with ONE diagonal: three and more boxes of the same depth (30–65 cm, within 3 cm) on one line,
   touching (gap up to 4 cm), each 40–125 cm wide and not square (width at least 1.2 of the depth). A single such box stays a mark (v1.80.0); a row of them is how some offices draw storage.
   Returns the set of the rects that stand in such a row */
export function cabRuns(rects, mpp) {
  const cm = v => v * mpp * 100, out = new Set(), tol = 3 / (mpp * 100), gap = 4 / (mpp * 100);
  for (const hz of [true, false]) {
    const c = rects.filter(r => { if (!r.d || r.x || r.hatch) return false; const W = cm(hz ? r.w : r.h), D = cm(hz ? r.h : r.w); return D >= 30 && D <= 65 && W >= 40 && W <= 125 && W / D >= 1.2; })
      .map(r => ({ r, a0: hz ? r.cx - r.w / 2 : r.cy - r.h / 2, a1: hz ? r.cx + r.w / 2 : r.cy + r.h / 2, c: hz ? r.cy : r.cx, d: hz ? r.h : r.w })).sort((a, z) => a.a0 - z.a0);
    const used = new Set();
    for (let i = 0; i < c.length; i++) { if (used.has(i)) continue; const run = [i]; let last = c[i];
      for (let j = i + 1; j < c.length; j++) { if (used.has(j)) continue; const q = c[j]; if (Math.abs(q.c - last.c) > tol || Math.abs(q.d - last.d) > tol) continue;
        const g = q.a0 - last.a1; if (g > gap) break; if (g < -gap) continue; run.push(j); last = q; }
      if (run.length >= 3) run.forEach(k => { used.add(k); out.add(c[k].r); }); }
  }
  return out;
}
/* a box filled with close lines running along its length: six and more lines inside it, parallel to its long side, each at least 85% of its length, at an even pitch of 1.5–9 cm.
   This is how full-height cupboards and fixed joinery are drawn in plan. A desk is empty, or has one or two lines (a cable tray, an edge); a stair's lines run across, 24–34 cm apart */
export function linedIn(lines, mpp, b) {
  if (!lines || b.x0 === undefined) return false;
  const hz = !!b.ux, arr = (hz ? lines.hs : lines.vs) || [], g = .02 / mpp, in1 = .01 / mpp, a0 = hz ? b.x0 : b.y0, a1 = hz ? b.x1 : b.y1, c0 = hz ? b.y0 : b.x0, c1 = hz ? b.y1 : b.x1, len = a1 - a0;
  const ps = []; for (const l of arr) { if (l[0] <= c0 + in1 || l[0] >= c1 - in1 || l[1] < a0 - g || l[2] > a1 + g || l[2] - l[1] < len * .85) continue; ps.push(l[0]); }
  ps.sort((a, z) => a - z); const u = ps.filter((v, i) => !i || v - ps[i - 1] > .01 / mpp); if (u.length < 6) return false;
  const lo = .015 / mpp, hi = .09 / mpp; let best = 1, k = 1, ref = 0;
  for (let i = 1; i < u.length; i++) { const d = u[i] - u[i - 1]; if (d >= lo && d <= hi && (k === 1 || Math.abs(d - ref) <= ref * .4)) { if (k === 1) ref = d; k++; } else { k = d >= lo && d <= hi ? 2 : 1; ref = d; } best = Math.max(best, k); }
  return best >= 6;
}
/* an X box standing inside another closed box, 6–30 cm clear of it on all four sides: a lift car in its shaft or a shaft with its walls drawn, in the offices that keep the X for lifts.
   A cabinet's cap or double outline is 1–4 cm away */
export function framedBy(rects, mpp, c) {
  if (c.x0 === undefined) return false; const lo = .06 / mpp, hi = .3 / mpp;
  return rects.some(q => { const m = [c.x0 - (q.cx - q.w / 2), (q.cx + q.w / 2) - c.x1, c.y0 - (q.cy - q.h / 2), (q.cy + q.h / 2) - c.y1]; return m.every(v => v >= lo && v <= hi); });
}
/* ---------- sofas and lounge seating (v1.84.0, from the drawing-conventions study of 12 Dec 2026) ---------- */
/* A sofa or an armchair drawn as a box is the size of a desk (180×80, 200×90) or of a meeting table, but it is not empty: a strip runs inside it along three sides exactly
   (the back and the two arms), 8–28 cm in from the edge and along half of each side and more, and the fourth side (the front) is open. Short lines square to the back,
   starting at it, cut the seat into equal places of 45–85 cm. A desk is empty, or has one line (a cable tray), or a double edge 1–4 cm in on all four sides; a drawer unit
   under it is one 40–45 cm part at one end, never an even division.
   Returns null, or { back: 'top'|'bot'|'lef'|'rig' (the side the back stands on), u: strips on three sides, seats, strong }.
   strong: three strips with the seat cut into even places of up to 85 cm, or a single-seat armchair. Three strips without a division, or one strip (a bench with a back and
   no arms) with an even division into places of up to 78 cm, are not sure: a reception counter with thick ends, a shared desk with a tray and lines between its places */
export function sofaIn(lines, mpp, b) {
  if (!lines || !mpp || b.x0 === undefined) return null;
  const hs = lines.hs || [], vs = lines.vs || [], lo = .08 / mpp, hi = .28 / mpp, g = .02 / mpp;
  const strip = (arr, c, sgn, a0, a1) => { let best = 0; for (const l of arr) { const d = (l[0] - c) * sgn; if (d < lo || d > hi || l[1] < a0 - g || l[2] > a1 + g) continue; if (l[2] - l[1] >= (a1 - a0) * .5 && (!best || d < best)) best = d; } return best; };
  const s = { top: strip(hs, b.y0, 1, b.x0, b.x1), bot: strip(hs, b.y1, -1, b.x0, b.x1), lef: strip(vs, b.x0, 1, b.y0, b.y1), rig: strip(vs, b.x1, -1, b.y0, b.y1) };
  const on = Object.keys(s).filter(k => s[k]), n = on.length; if (n !== 1 && n !== 3) return null;
  const opp = { top: 'bot', bot: 'top', lef: 'rig', rig: 'lef' }, back = n === 1 ? on[0] : opp[Object.keys(s).find(k => !s[k])], hz = back === 'top' || back === 'bot';
  /* W along the back, D from the back to the front. The back stands on a long side, or the box is nearly square (an armchair) */
  const W = (hz ? b.x1 - b.x0 : b.y1 - b.y0) * mpp, D = (hz ? b.y1 - b.y0 : b.x1 - b.x0) * mpp;
  if (D < .55 || D > 1.2 || W < .6 || W > 4.2 || W < D * (n === 3 ? .74 : 1.2)) return null;
  const a0 = (hz ? b.x0 : b.y0) + (n === 3 ? s[hz ? 'lef' : 'top'] : 0), a1 = (hz ? b.x1 : b.y1) - (n === 3 ? s[hz ? 'rig' : 'bot'] : 0);
  const bl = back === 'top' ? b.y0 + s.top : back === 'bot' ? b.y1 - s.bot : back === 'lef' ? b.x0 + s.lef : b.x1 - s.rig, fe = back === 'top' ? b.y1 : back === 'bot' ? b.y0 : back === 'lef' ? b.x1 : b.x0;
  const z0 = Math.min(bl, fe), z1 = Math.max(bl, fe), c0 = hz ? b.y0 : b.x0, c1 = hz ? b.y1 : b.x1, t3 = .03 / mpp, cs = [];
  /* the lines between the places: square to the back, touching it, along half the seat's depth and more */
  for (const l of hz ? vs : hs) { if (l[0] < a0 + .3 / mpp || l[0] > a1 - .3 / mpp || l[1] < c0 - g || l[2] > c1 + g) continue;
    if (l[1] > bl + t3 || l[2] < bl - t3 || Math.min(l[2], z1) - Math.max(l[1], z0) < (z1 - z0) * .5) continue; cs.push(l[0]); }
  cs.sort((x, y) => x - y); const u = cs.filter((v, i) => !i || v - cs[i - 1] > t3), pts = [a0, ...u, a1], parts = pts.slice(1).map((v, i) => (v - pts[i]) * mpp);
  const mn = Math.min(...parts), mx = Math.max(...parts), even = parts.length >= 2 && mn >= .45 && mx <= 1.1 && mx / mn <= 1.3;
  if (n === 1) return even && mx <= .78 ? { back, u: false, seats: parts.length, strong: false } : null;   /* places of 80 cm and more along a tray line are a shared desk */
  if (parts.length >= 2 && !even) return { back, u: true, seats: parts.length, strong: false };
  const seat = (a1 - a0) * mpp; if (seat < .4) return null;
  return { back, u: true, seats: parts.length, strong: even ? mx <= .85 : seat <= 1.1 && W <= 1.3 && D >= .65 };
}
/* the sofa (of those given) whose open front faces the box b { x0, y0, x1, y1 }: b stands lo–hi metres in front of it, and 60% and more of b's width lies before the sofa */
export function sofaFront(sofas, mpp, b, lo = .2, hi = .65) {
  return (sofas || []).find(f => { const hz = f.back === 'top' || f.back === 'bot';
    const gap = (f.back === 'top' ? b.y0 - f.y1 : f.back === 'bot' ? f.y0 - b.y1 : f.back === 'lef' ? b.x0 - f.x1 : f.x0 - b.x1) * mpp; if (gap < lo || gap > hi) return false;
    const p0 = hz ? b.x0 : b.y0, p1 = hz ? b.x1 : b.y1, f0 = hz ? f.x0 : f.y0, f1 = hz ? f.x1 : f.y1; return Math.min(p1, f1) - Math.max(p0, f0) >= (p1 - p0) * .6; }) || null;
}
/* ---------- kitchens and wash basins (v1.85.0, from the drawing-conventions study of 13 Dec 2026) ---------- */
/* a word that names a kitchen appliance or a sink, written inside a box. Whole words only; no short tags (DW, MW, REF can be an item tag of a desk) */
const KIT_HE = ['מקרר', 'מקפיא', 'מדיח', 'מיקרוגל', 'כיור', 'כיריים', 'תנור'];
const KIT_RE = [new RegExp('(?:^|[^א-ת])ה?(?:' + KIT_HE.join('|') + ')(?![א-ת])'), new RegExp('(?:^|[^א-ת])(?:' + KIT_HE.map(w => [...w].reverse().join('')).join('|') + ')ה?(?![א-ת])'),
  /(?:^|[^a-z])(?:fridge|refrigerator|freezer|dish\s*washer|microwave|sink|oven|hob|cooktop)(?![a-z])/i];
export function kitchenWord(str) { const s = String(str || ''); return KIT_RE.some(r => r.test(s)); }
/* A kitchen worktop, a sink unit or a vanity top is a box of desk size (90×60, 120×60, 140×60, 180×70), but it is not empty:
   bowl: a closed rounded shape 25–62 cm across lying wholly inside the box (its middle at least 0.4 of its size from every edge), with a small round drain or tap (under 12 cm) inside it.
   hob: three and more rings of 10–28 cm (burners; rings drawn one inside another count once), of like size (largest up to 2.3 of the smallest), apart from one another, all within 95 × 62 cm.
   A desk is empty; a grommet is one small circle; a chair pushed under a desk lies half outside it.
   Returns null, or { bowls, rings, sure }. sure: two bowls and more (a double sink, a vanity top with two basins), or a bowl with a hob in the same top.
   One bowl alone (maybe a table lamp or a plant on a desk) and a hob alone (maybe plates on a dining table) are not sure */
export function wetIn(lines, mpp, b) {
  if (!lines || !mpp || !lines.curves || b.x0 === undefined) return null;
  const cv = lines.curves.filter(c => c[3] && c[0] > b.x0 && c[0] < b.x1 && c[1] > b.y0 && c[1] < b.y1); if (cv.length < 2) return null;
  const m = c => c[2] * mpp, deep = (c, k) => Math.min(c[0] - b.x0, b.x1 - c[0], c[1] - b.y0, b.y1 - c[1]) >= c[2] * k, dist = (a, z) => Math.hypot(a[0] - z[0], a[1] - z[1]);
  const small = cv.filter(c => m(c) < .12), bowls = [];
  for (const c of cv.filter(c => m(c) >= .25 && m(c) <= .62 && deep(c, .4)).sort((a, z) => z[2] - a[2])) {
    if (bowls.some(o => dist(o, c) < o[2] * .5)) continue;   /* the bowl's inner line */
    if (small.some(q => dist(q, c) < c[2] * .5)) bowls.push(c); }
  const rg = []; for (const c of cv.filter(c => m(c) >= .1 && m(c) <= .28 && deep(c, .5)).sort((a, z) => z[2] - a[2])) {
    if (bowls.some(o => dist(o, c) < o[2] * .55) || rg.some(o => dist(o, c) < o[2] * .5)) continue; rg.push(c); }
  let rings = 0;
  for (const c of rg) { const g = rg.filter(o => dist(o, c) * mpp <= .8); if (g.length < 3 || g.length <= rings) continue;
    const ds = g.map(m), xs = g.map(o => o[0]), ys = g.map(o => o[1]), w = (Math.max(...xs) - Math.min(...xs)) * mpp, h = (Math.max(...ys) - Math.min(...ys)) * mpp;
    if (Math.max(...ds) / Math.min(...ds) > 2.3 || Math.max(w, h) > .95 || Math.min(w, h) > .62) continue;
    if (g.some(o => g.some(q => q !== o && dist(o, q) < (o[2] + q[2]) * .45))) continue;   /* burners stand apart */
    rings = g.length; }
  if (!bowls.length && !rings) return null;
  return { bowls: bowls.length, rings, sure: bowls.length >= 2 || (bowls.length >= 1 && rings >= 3) };
}
/* shared desks drawn as one slab (v1.88.0, from the drawing-conventions study of 16 Dec 2026). A long bench for six, eight or twelve people is often one rectangle
   with a line (or the two lines of a cable trunking, up to 35 cm apart) along its middle and lines across it between the seats, and no box for each desk.
   Read only when it is strict: the slab is 1.97–15 m long and 1.1–2 m deep; the middle line or lines leave two rows of the same depth (within 3 cm), 55–92 cm each;
   the lines across cut the length into two cells and more, all of the same length (within 4 cm), 100–205 cm, each lying along the slab. A line across may be drawn in
   pieces that stop at the trunking (gaps up to 35 cm). A line that runs on past the slab by 15 cm and more (an axis, a dimension line, a wall) is not one of its own.
   Returns the cells as boxes [x0, y0, x1, y1], or null: toilet cubicles (cells standing across), a wall of cupboards (one row), shelving (short cells), a room */
export function benchCells(lines, mpp, b) {
  if (!lines || !lines.hs || !lines.vs || !(mpp > 0)) return null;
  const hz = b.x1 - b.x0 >= b.y1 - b.y0, a0 = hz ? b.x0 : b.y0, a1 = hz ? b.x1 : b.y1, c0 = hz ? b.y0 : b.x0, c1 = hz ? b.y1 : b.x1;
  const Lm = (a1 - a0) * mpp, Sm = (c1 - c0) * mpp; if (Lm < 1.97 || Lm > 15 || Sm < 1.1 || Sm > 2) return null;
  const e = .04 / mpp, over = .15 / mpp;
  const cuts = (list, p0, p1, lo, hi, maxGap, lhz) => { const m = (hi - lo) * .06, own = list.filter(l => l[0] > p0 + e && l[0] < p1 - e && l[2] > lo && l[1] < hi && l[1] > lo - over && l[2] < hi + over && !dimLine(lines, mpp, lhz, l[0], l[1], l[2])).sort((a, z) => a[0] - z[0]);
    const out = []; let g = [];
    const flush = () => { if (!g.length) return; g.sort((a, z) => a[1] - z[1]); if (g[0][1] <= lo + m) { let pos = g[0][2], ok = true; for (const l of g.slice(1)) { if (l[1] > pos + maxGap) { ok = false; break; } pos = Math.max(pos, l[2]); }
        if (ok && pos >= hi - m) out.push(g.reduce((k, l) => k + l[0], 0) / g.length); } g = []; };
    for (const l of own) { if (g.length && l[0] - g[g.length - 1][0] > e / 2) flush(); g.push(l); } flush();
    return out.filter((v, i) => !i || v - out[i - 1] > .03 / mpp); };
  const mid = cuts(hz ? lines.hs : lines.vs, c0, c1, a0, a1, .12 / mpp, hz);
  if (mid.length < 1 || mid.length > 2 || (mid[mid.length - 1] - mid[0]) * mpp > .35) return null;
  const d1 = (mid[0] - c0) * mpp, d2 = (c1 - mid[mid.length - 1]) * mpp; if (Math.abs(d1 - d2) > .03 || d1 < .55 || d1 > .92) return null;
  const acr = cuts(hz ? lines.vs : lines.hs, a0, a1, c0, c1, .35 / mpp, !hz); if (!acr.length) return null;
  const A = [a0, ...acr, a1], len = A.slice(1).map((v, i) => (v - A[i]) * mpp);
  if (Math.max(...len) - Math.min(...len) > .04 || Math.min(...len) < 1 || Math.max(...len) > 2.05 || Math.min(...len) <= d1) return null;
  const cells = []; for (let i = 0; i + 1 < A.length; i++) for (const [ca, cb] of [[c0, mid[0]], [mid[mid.length - 1], c1]]) cells.push(hz ? [A[i], ca, A[i + 1], cb] : [ca, A[i], cb, A[i + 1]]);
  return cells;
}
/* the raised shelf of a reception counter (v1.89.0, from the drawing-conventions study of 17 Dec 2026). A straight counter is often one rectangle with one line
   along its whole length: a narrow band on the visitors' side (the shelf they sign on, about 30 cm) and a wide band on the clerk's side (the worktop).
   Strict: the box is 1.4–6.2 m long and 55–110 cm deep; one line (or the two of a panel's thickness, up to 6 cm apart) runs inside it from end to end (pieces with gaps
   up to 12 cm), leaving a band of 18–42 cm on one side and 45 cm and more on the other, the wide one wider by 10 cm and more. No line crosses the box, and a line that runs
   on past the box by 15 cm and more (an axis, a dimension line, a wall) is not one of its own.
   Returns { side, depth }: side is the shelf's side in the table's frame (+1 towards the normal (−uy, ux), as sit and chairs[0]), depth in metres. Or null:
   a cable tray or a screen (a band under 18 cm), two desks back to back or a bench (a line down the middle), a splashback, a cupboard, a grid */
export function counterShelf(lines, mpp, b) {
  if (!lines || !lines.hs || !lines.vs || !(mpp > 0) || !b || b.x0 === undefined) return null;
  const hz = b.x1 - b.x0 >= b.y1 - b.y0, a0 = hz ? b.x0 : b.y0, a1 = hz ? b.x1 : b.y1, c0 = hz ? b.y0 : b.x0, c1 = hz ? b.y1 : b.x1;
  const Lm = (a1 - a0) * mpp, Sm = (c1 - c0) * mpp; if (Lm < 1.4 || Lm > 6.2 || Sm < .55 || Sm > 1.1) return null;
  const e = .04 / mpp, over = .15 / mpp, m = (a1 - a0) * .05, gap = .12 / mpp;
  const along = (hz ? lines.hs : lines.vs).filter(l => l[0] > c0 + e && l[0] < c1 - e && l[2] > a0 && l[1] < a1 && l[1] > a0 - over && l[2] < a1 + over && !dimLine(lines, mpp, hz, l[0], l[1], l[2])).sort((p, q) => p[0] - q[0]);
  const full = []; let g = [];
  const flush = () => { if (!g.length) return; g.sort((p, q) => p[1] - q[1]); if (g[0][1] <= a0 + m) { let pos = g[0][2], ok = true; for (const l of g.slice(1)) { if (l[1] > pos + gap) { ok = false; break; } pos = Math.max(pos, l[2]); }
      if (ok && pos >= a1 - m) full.push(g.reduce((k, l) => k + l[0], 0) / g.length); } g = []; };
  for (const l of along) { if (g.length && l[0] - g[g.length - 1][0] > .02 / mpp) flush(); g.push(l); } flush();
  if (!full.length || (full[full.length - 1] - full[0]) * mpp > .06) return null;
  const across = (hz ? lines.vs : lines.hs).some(l => l[0] > a0 + e && l[0] < a1 - e && Math.min(l[2], c1) - Math.max(l[1], c0) >= (c1 - c0) * .6);
  if (across) return null;
  const d1 = (full[0] - c0) * mpp, d2 = (c1 - full[full.length - 1]) * mpp, low = d1 < d2, strip = Math.min(d1, d2), work = Math.max(d1, d2);
  if (strip < .18 || strip > .42 || work < .45 || work < strip + .1) return null;
  return { side: hz ? (low ? -1 : 1) : (low ? 1 : -1), depth: strip };
}
/* how much ink lies just outside one long edge of a box (3–11 cm out, along its middle 76%): a wall running along that edge fills the band. gray is the page raster at factor f */
export function inkBeside(gray, f, mpp, b, side) {
  if (!gray || !gray.data || !(mpp > 0) || !b || b.x0 === undefined) return 0;
  const gd = gray.data, gw = gray.cols, gh = gray.rows, hz = b.x1 - b.x0 >= b.y1 - b.y0, a = .03 / mpp * f, z = .11 / mpp * f;
  const x0 = b.x0 * f, x1 = b.x1 * f, y0 = b.y0 * f, y1 = b.y1 * f, mx = (x1 - x0) * .12, my = (y1 - y0) * .12;
  /* side +1 is the normal (−uy, ux): below a lying box (+y), to the left of a standing one (−x) */
  const [xa, ya, xb, yb] = hz ? (side > 0 ? [x0 + mx, y1 + a, x1 - mx, y1 + z] : [x0 + mx, y0 - z, x1 - mx, y0 - a]) : (side > 0 ? [x0 - z, y0 + my, x0 - a, y1 - my] : [x1 + a, y0 + my, x1 + z, y1 - my]);
  let n = 0, k = 0; for (let y = Math.max(0, Math.round(ya)); y <= Math.min(gh - 1, Math.round(yb)); y++) for (let x = Math.max(0, Math.round(xa)); x <= Math.min(gw - 1, Math.round(xb)); x++) { n++; if (gd[y * gw + x] < 215) k++; }
  return n ? k / n : 0;
}
/* what a table with a counter's shelf is (v1.89.0). A long table (of meeting-table size, up to a metre deep) with two chairs and more, all on one side, and the shelf along
   the other side: a reception counter for as many clerks (a box read only for its shelf, t.shelfBox, also with one chair). A desk standing alone (not in a row, not half of a pair, no return, 1.6 m and longer) with its chair on one side and
   a shelf of 20 cm and more along the other: still a desk, only marked for a look. Returns { as: 'counter' | 'mark', sit, n } or null */
export function shelfCounter(t, sh) {
  if (!t || !sh) return null;
  if (t.kind === 'meeting') { if (t.S > 1.0 || !t.chairs) return null; const a = t.chairs[0].length, b = t.chairs[1].length; if ((a && b) || a + b < (t.shelfBox ? 1 : 2)) return null;
    const s = a ? 1 : -1; return sh.side === -s ? { as: 'counter', sit: s, n: a + b } : null; }
  if (t.kind === 'desk') { if (t.ret || t.mate || t.skip || t.counter || t.cell || t.lsh || t.open || t.hrun || t.group || !t.seenRaw || !t.sit || t.L < 1.6 || sh.depth < .2) return null;
    return sh.side === -Math.sign(t.sit) ? { as: 'mark', sit: Math.sign(t.sit), n: 1 } : null; }
  return null;
}
/* ---------- rugs and planters (v1.95.0, from the drawing-conventions study of 22 Dec 2026) ---------- */
/* A rug is a rectangle of a table's size lying on the floor (80×150, 140×200, 160×230), and a planter is a box of a return's size (120×40). Neither is furniture of ours.
   decorWord: the name of a rug or of a planter written in a box ("שטיח", "אדנית", RUG, PLANTER), read both ways round. A note about the floor's finish that happens to
   stand on a desk ("שטיח מקיר לקיר", "אריחי שטיח", CARPET TILE) is not such a name, and neither is the bare English CARPET, which names a finish. Returns 'rug', 'plant' or '' */
const DEC_RUG = ['שטיח', 'שטיחון', 'מרבד'], DEC_PLANT = ['עציץ', 'עציצים', 'אדנית', 'אדניות', 'צמחיה', 'צמחייה'], DEC_FLOOR = ['מקיר', 'אריח', 'אריחי', 'ריצוף', 'חיפוי', 'גמר'];
const decRe = ws => [new RegExp('(?:^|[^א-ת])[הו]?(?:' + ws.join('|') + ')(?![א-ת])'), new RegExp('(?:^|[^א-ת])(?:' + ws.map(w => [...w].reverse().join('')).join('|') + ')[הו]?(?![א-ת])')];
const DEC_RE = { rug: decRe(DEC_RUG).concat([/(?:^|[^a-z])(?:rugs?|(?:door|chair|floor)\s*mats?)(?![a-z])/i]), plant: decRe(DEC_PLANT).concat([/(?:^|[^a-z])(?:planters?|plants?|potted)(?![a-z])/i]),
  floor: decRe(DEC_FLOOR).concat([/tile|wall\s*to\s*wall|broadloom|finish|floor(?:ing)?(?!\s*mat)/i]) };
export function floorNote(str) { const s = String(str || ''); return DEC_RE.floor.some(r => r.test(s)); }
export function decorWord(str) { const s = String(str || ''); if (DEC_RE.rug.some(r => r.test(s))) return DEC_RE.floor.some(r => r.test(s)) ? '' : 'rug'; return DEC_RE.plant.some(r => r.test(s)) ? 'plant' : ''; }
/* rugOn: a box of a meeting table's size with a piece of furniture standing well inside it: a box of 60×45 cm and more, or a round of 60–150 cm, lying wholly inside,
   15 cm and more clear of all four edges, and taking up to half of its area. That is a rug with a coffee table or a small table on it (or the outline of a zone), not one big table.
   What is drawn in a table is smaller (a cable flap, a trunking 10–40 cm deep), touches an edge (cells, a pedestal), or follows the outline closely (a double edge).
   Returns 'box', 'round' or '' */
export function rugOn(rects, rounds, mpp, t) {
  if (!mpp || !t || t.x0 === undefined) return '';
  const m = .15 / mpp, A = (t.x1 - t.x0) * (t.y1 - t.y0), cmv = v => v * mpp * 100, inn = (x0, y0, x1, y1) => x0 >= t.x0 + m && x1 <= t.x1 - m && y0 >= t.y0 + m && y1 <= t.y1 - m;
  if ((rects || []).some(q => { if (q.x || q.d || q.hatch) return false; const l = cmv(Math.max(q.w, q.h)), s = cmv(Math.min(q.w, q.h)); return l >= 60 && s >= 45 && q.w * q.h <= A * .5 && inn(q.cx - q.w / 2, q.cy - q.h / 2, q.cx + q.w / 2, q.cy + q.h / 2); })) return 'box';
  if ((rounds || []).some(c => { const d = cmv(c[2]); return d >= 60 && d <= 150 && c[2] * c[2] * .785 <= A * .5 && inn(c[0] - c[2] / 2, c[1] - c[2] / 2, c[0] + c[2] / 2, c[1] + c[2] / 2); })) return 'round';
  return '';
}
/* plantsIn: a box of a return's size (80 cm long and more) filled with plants: eight and more true curved pieces (each up to 40 cm) lying inside it, in three of its four
   quarters along its length and spread over 75 cm and more, on both halves of its depth (three and more on each), with fewer than half as many curved pieces in the 35 cm
   beside its long sides. A chair pushed under a return is 70 cm wide at most, stands on one side, and most of it is outside the box; a sink or a hob is one group.
   Returns the number of curved pieces, or 0 */
export function plantsIn(curves, mpp, b) {
  if (!curves || !mpp || !b || b.x0 === undefined || b.L < .8) return 0;
  const g = .01 / mpp, o = .35 / mpp, hz = !!b.ux, a0 = hz ? b.x0 : b.y0, len = (hz ? b.x1 : b.y1) - a0, c0 = hz ? b.y0 : b.x0, c1 = hz ? b.y1 : b.x1, mid = (c0 + c1) / 2, qs = new Set();
  let n = 0, out = 0, lo = Infinity, hi = -Infinity; const half = [0, 0];
  for (const c of curves) { if (!c[3] || c[2] * mpp > .4) continue; const a = hz ? c[0] : c[1], d = hz ? c[1] : c[0]; if (a <= a0 + g || a >= a0 + len - g) continue;
    if (d > c0 + g && d < c1 - g) { n++; qs.add(Math.min(3, Math.floor((a - a0) / len * 4))); lo = Math.min(lo, a); hi = Math.max(hi, a); half[d < mid ? 0 : 1]++; }
    else if (d > c0 - o && d < c1 + o) out++; }
  return n >= 8 && qs.size >= 3 && (hi - lo) * mpp >= .75 && half[0] >= 3 && half[1] >= 3 && out < n / 2 ? n : 0;
}
/* ---------- phone booths and office pods (v1.96.0, from the drawing-conventions study of 23 Dec 2026) ---------- */
/* A phone booth or an acoustic pod is a small room that arrives as a piece of furniture: a shell of 100×100 (one person) to about 235×130 or 210×155 (four) and 285×205 (six),
   with a door in one side that always opens outwards, and inside it a small table fixed to a wall and one or two benches. The shell of a four-person pod has the size of a
   meeting table, its benches (110×60) and its table (90×70) the size of desks. None of them is furniture of ours.
   podWord: the name of such a booth written in a box ("תא טלפון", "תא שקט", "פוד", PHONE BOOTH, POD), read both ways round. The bare word BOOTH is not one (a seating booth
   is a table with two sofas), and neither is the name of a room ("חדר שקט") */
const POD_RE = [/(?:^|[^א-ת])[הובל]?(?:תאי?\s+(?:ה?טלפון|ה?טלפונים|שקט|שקטים|אקוסטי|אקוסטיים|שיחות|שיחה|זום)|פוד(?:ים)?)(?![א-ת])/, /(?:^|[^א-ת])(?:(?:ןופלטה?|םינופלטה?|טקש|םיטקש|יטסוקא|םייטסוקא|תוחיש|החיש|םוז)\s+י?את|(?:םי)?דופ)[הובל]?(?![א-ת])/,
  /(?:^|[^a-z])(?:(?:phone|call|focus|acoustic|quiet|zoom|privacy|silent)\s*(?:booth|pod)s?|(?:office|meeting|work|acoustic)\s*pods?|pods?)(?![a-z])/i];
export function podWord(str) { const s = String(str || ''); return POD_RE.some(r => r.test(s)); }
/* podDoor: a door standing in the edge of the box b and opening away from it: a quarter circle of 55–105 cm (c[5]) whose hinge lies on one of the box's edges (within 10 cm:
   the shell is 3–8 cm thick and is often drawn as two boxes), whose closed leaf lies along that same edge and within its length, and whose swing is outside the box.
   A door in a wall beside a desk has its leaf running on past the desk's corner; a door opening into a room has its swing inside. Returns the curve, or null */
export function podDoor(curves, mpp, b) {
  if (!curves || !mpp || !b || b.x0 === undefined) return null;
  const e = .1 / mpp, g = .05 / mpp;
  for (const c of curves) { if (!c[3] || !c[5]) continue; const R = c[2], r = R * mpp; if (r < .55 || r > 1.05) continue;
    const hx = c[6], hy = c[7], sx = c[0] < hx ? -1 : 1, sy = c[1] < hy ? -1 : 1;
    for (const [ey, out] of [[b.y0, -1], [b.y1, 1]]) if (Math.abs(hy - ey) <= e && sy === out && Math.min(hx, hx + sx * R) >= b.x0 - g && Math.max(hx, hx + sx * R) <= b.x1 + g) return c;
    for (const [ex, out] of [[b.x0, -1], [b.x1, 1]]) if (Math.abs(hx - ex) <= e && sx === out && Math.min(hy, hy + sy * R) >= b.y0 - g && Math.max(hy, hy + sy * R) <= b.y1 + g) return c; }
  return null;
}
/* podShells: the boxes of the drawing that are the shell of a booth or a pod. By its door: a box of 95–245 × 95–165 cm (one to four people) with a door standing in its edge
   and opening outwards; a room that small is a booth or a cupboard. By its name: a box of 95–300 × 95–280 cm with the name of a booth written in it.
   Boxes with an X, a diagonal or hatching are structure and are not looked at. Returns [{ x0, y0, x1, y1, by: 'door'|'name', txt }] */
export function podShells(rects, mpp, curves, texts) {
  if (!rects || !mpp) return [];
  const out = [], e2 = .02 / mpp;
  for (const r of rects) { if (r.x || r.d || r.hatch) continue; const L = Math.max(r.w, r.h) * mpp, S = Math.min(r.w, r.h) * mpp; if (S < .95 || L > 3 || S > 2.8) continue;
    const b = { x0: r.cx - r.w / 2, x1: r.cx + r.w / 2, y0: r.cy - r.h / 2, y1: r.cy + r.h / 2 };
    const k = (texts || []).find(q => q[0] > b.x0 - e2 && q[0] < b.x1 + e2 && q[1] > b.y0 - e2 && q[1] < b.y1 + e2 && podWord(q[2]));
    if (k) { out.push({ ...b, by: 'name', txt: k[2] }); continue; }
    if (L <= 2.45 && S <= 1.65 && podDoor(curves, mpp, b)) out.push({ ...b, by: 'door' }); }
  return out;
}
/* ---------- what hangs from the ceiling: light fittings and air diffusers printed with the furniture (v1.97.0, from the drawing-conventions study of 24 Dec 2026) ---------- */
/* lightGrid: boxes of one size at a ceiling-tile module (long side 60, 120 or 150 cm, short side 8–64 cm: a 60×60 or 60×120 panel, a 30×120 or 20×150 strip), all lying
   the same way and standing APART (boxes of that size closer than 40 cm to one another are left out) in a regular lattice: three rows and more and three columns and more, nine boxes and more filling 70% of the lattice, with 40 cm and
   more of clear floor between neighbours both ways, and one pitch along the rows and one along the columns (within 8%, four fifths of the steps and more).
   That is how recessed panels, strip lights and air diffusers are set out in a ceiling, with or without an X or a diagonal in each. Desks stand against each other in
   benches, cupboards stand side by side along a wall; a training room is the one piece of furniture set out like this, and its chairs tell (the planner looks at them).
   B: [{ x0, y0, x1, y1 }]. Returns a flag for each box: true when it stands in such a lattice */
export function lightGrid(B, mpp) {
  const n = B.length, flag = new Array(n).fill(false); if (!mpp || n < 9 || n > 6000) return flag;
  const groups = [];
  B.forEach((b, i) => { const w = b.x1 - b.x0, h = b.y1 - b.y0, L = Math.max(w, h) * mpp * 100, S = Math.min(w, h) * mpp * 100;
    if (!(S >= 8 && S <= 64) || ![60, 120, 150].some(v => Math.abs(L - v) <= 4)) return;
    const g = groups.find(q => Math.abs(q.w - w) <= Math.max(1, q.w * .03) && Math.abs(q.h - h) <= Math.max(1, q.h * .03)); if (g) g.m.push(i); else groups.push({ w, h, m: [i] }); });
  const med = a => { const v = a.slice().sort((p, q) => p - q); return v[v.length >> 1]; };
  for (const g of groups) { if (g.m.length < 9) continue;
    const t = Math.max(.03 / mpp, Math.min(g.w, g.h) * .06), gap = .4 / mpp, far = 6 / mpp;
    /* boxes of this size standing against each other (a bench of desks, a wall of cupboards, a paved field) are furniture or floor: only the ones standing alone are looked at */
    const M = g.m.filter(i => !g.m.some(j => j !== i && Math.hypot(Math.max(0, Math.abs(B[i].x0 + B[i].x1 - B[j].x0 - B[j].x1) / 2 - g.w), Math.max(0, Math.abs(B[i].y0 + B[i].y1 - B[j].y0 - B[j].y1) / 2 - g.h)) < gap)), m = M.length; if (m < 9) continue;
    const cx = M.map(i => (B[i].x0 + B[i].x1) / 2), cy = M.map(i => (B[i].y0 + B[i].y1) / 2);
    /* the nearest neighbour to the right in the same row, and below in the same column */
    const nx = new Array(m).fill(-1), ny = new Array(m).fill(-1);
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { if (i === j) continue;
      if (Math.abs(cy[i] - cy[j]) < t && cx[j] > cx[i] + t && (nx[i] < 0 || cx[j] < cx[nx[i]])) nx[i] = j;
      if (Math.abs(cx[i] - cx[j]) < t && cy[j] > cy[i] + t && (ny[i] < 0 || cy[j] < cy[ny[i]])) ny[i] = j; }
    const par = M.map((_, i) => i), find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
    for (let i = 0; i < m; i++) { const a = nx[i], b = ny[i];
      if (a >= 0 && cx[a] - cx[i] <= far) par[find(i)] = find(a);
      if (b >= 0 && cy[b] - cy[i] <= far) par[find(i)] = find(b); }
    const comp = new Map(); for (let i = 0; i < m; i++) { const c = find(i); (comp.get(c) || comp.set(c, []).get(c)).push(i); }
    for (const C of comp.values()) { if (C.length < 9) continue;
      const q = v => Math.round(v / t / 2), rows = new Set(C.map(i => q(cy[i]))).size, cols = new Set(C.map(i => q(cx[i]))).size;
      if (rows < 3 || cols < 3 || C.length < rows * cols * .7) continue;
      const dx = C.filter(i => nx[i] >= 0).map(i => cx[nx[i]] - cx[i]), dy = C.filter(i => ny[i] >= 0).map(i => cy[ny[i]] - cy[i]); if (dx.length < 6 || dy.length < 6) continue;
      const mx = med(dx), my = med(dy);
      if (dx.filter(d => Math.abs(d - mx) <= mx * .08).length < dx.length * .8 || dy.filter(d => Math.abs(d - my) <= my * .08).length < dy.length * .8) continue;
      C.forEach(i => { flag[M[i]] = true; }); } }
  return flag;
}
export function classifyRects(rects, mpp, thinPairs = [], lines = null) {
  const bands = titleBands(rects, mpp, lines), inBand = (x, y) => bands.some(b => x > b[0] && x < b[2] && y > b[1] && y < b[3]);
  if (bands.length) { rects = rects.filter(r => !inBand(r.cx, r.cy)); thinPairs = thinPairs.filter(r => !inBand(r.cx, r.cy)); }
  /* the tiles of a paved floor or ceiling, drawn each as a box of its own, are not furniture (v1.94.0) */
  let tiles = 0; { const tl = tileCells(rects.map(r => ({ x0: r.cx - r.w / 2, x1: r.cx + r.w / 2, y0: r.cy - r.h / 2, y1: r.cy + r.h / 2, k: r.x || r.d }))); if (tl.some(Boolean)) { tiles = tl.filter(Boolean).length; rects = rects.filter((_, i) => !tl[i]); } }
  /* light fittings and diffusers set out in a lattice over the room (v1.97.0): the boxes stay in the list (a desk may still stand under one), and are remembered */
  const lum = new Set(); if (mpp) { const lg = lightGrid(rects.map(r => ({ x0: r.cx - r.w / 2, x1: r.cx + r.w / 2, y0: r.cy - r.h / 2, y1: r.cy + r.h / 2 })), mpp); rects.forEach((r, i) => { if (lg[i]) lum.add(r); }); }
  const LUM_WHY = 'תיבות באותה מידה עומדות במרחקים שווים זו מזו, בשורות ובטורים, על פני החדר: כך מסודרים גופי תאורה או מפזרי מיזוג בתקרה, ולא רהיטים';
  /* desk lengths: 90–200 (a 90×65 cell of a workstation block, 175/80 written on many drawings – v1.79.0) */
  const cm = v => v * mpp * 100, DW = [90, 100, 110, 120, 130, 140, 150, 160, 170, 175, 180, 190, 200], DD = [60, 65, 70, 75, 80, 90], is = (v, a, t) => a.some(x => Math.abs(v - x) <= t), R = v => Math.round(v);
  const tables = [], rets = [], cabs = [];
  rects = rects.filter(r => !r.hatch);   /* hatched boxes are structure (v1.79.0) */
  /* rounded outlines of meeting-table size (v1.83.0). One that a plain box already covers (the same top drawn twice) is not added */
  if (lines && lines.soft) for (const q of lines.soft) { const L = cm(Math.max(q.w, q.h)), S = cm(Math.min(q.w, q.h)); if (L < 197 || L > 620 || S < 85 || S > 160 || inBand(q.cx, q.cy)) continue;
    if (rects.some(r => Math.abs(r.cx - q.cx) < q.w * .1 && Math.abs(r.cy - q.cy) < q.h * .1 && r.w >= q.w * .8 && r.w <= q.w * 1.1 && r.h >= q.h * .8 && r.h <= q.h * 1.1)) continue;
    rects = rects.concat([{ cx: q.cx, cy: q.cy, w: q.w, h: q.h, x: false, d: false, soft: q.soft, shape: q.shape, dash: q.dash, ly: q.ly }]); }
  /* a desk and its return drawn as one L-shaped outline (v1.87.0). The outline is cut into the desk (one arm, whole) and the return (what is left of the other arm)
     only when the desk has the size of a desk (90–200 × 60–90, or 203–242 × 68–85) and the return that of a return (35–65 wide, reaching 50–160 out, and longer than
     it is wide). When both ways of cutting fit, the deeper arm is the desk, then the longer. A part already drawn as a box of its own is not added again.
     Anything else (a corner sofa with 90 cm arms, a long kitchen run, a room, a bench 40 deep) is left alone */
  if (lines && lines.ells) for (const q of lines.ells) { const W = cm(q.x1 - q.x0), H = cm(q.y1 - q.y0), A = cm(q.a), Bt = cm(q.b);
    const dOK = (l, s2) => (is(l, DW, 4) && is(s2, DD, 4)) || (l >= 203 && l <= 242 && s2 >= 68 && s2 < 85), rOK = (wd, out) => wd >= 35 && wd <= 65.5 && out >= 50 && out <= 160 && out > wd + 2;
    const o1 = dOK(W, Bt) && rOK(A, H - Bt), o2 = dOK(H, A) && rOK(Bt, W - A); if (!o1 && !o2) continue;
    const lying = o1 && o2 ? (Math.abs(Bt - A) >= 2 ? Bt > A : W >= H) : o1;
    const hy0 = q.my < 0 ? q.y1 - q.b : q.y0, hy1 = q.my < 0 ? q.y1 : q.y0 + q.b, vx0 = q.mx < 0 ? q.x1 - q.a : q.x0, vx1 = q.mx < 0 ? q.x1 : q.x0 + q.a;
    const box = (xa, ya, xb, yb) => ({ cx: (xa + xb) / 2, cy: (ya + yb) / 2, w: xb - xa, h: yb - ya, x: false, d: false, lsh: true, dash: q.dash, ly: q.ly });
    const two = lying ? [box(q.x0, hy0, q.x1, hy1), box(vx0, q.my < 0 ? q.y0 : hy1, vx1, q.my < 0 ? hy0 : q.y1)] : [box(vx0, q.y0, vx1, q.y1), box(q.mx < 0 ? q.x0 : vx1, hy0, q.mx < 0 ? vx0 : q.x1, hy1)];
    if (inBand(two[0].cx, two[0].cy)) continue; const g3 = .03 / mpp;
    rects = rects.concat(two.filter(o => !rects.some(r => Math.abs(r.cx - o.cx) < g3 && Math.abs(r.cy - o.cy) < g3 && Math.abs(r.w - o.w) < g3 && Math.abs(r.h - o.h) < g3))); }
  const runs = cabRuns(rects, mpp);   /* rows of boxes with one diagonal each: a wall of cupboards (v1.82.0) */
  for (const r of rects) {
    const L = cm(Math.max(r.w, r.h)), S = cm(Math.min(r.w, r.h)), hz = r.w >= r.h;
    const b = { cx: r.cx, cy: r.cy, L: L / 100, S: S / 100, ux: hz ? 1 : 0, uy: hz ? 0 : 1, x0: r.cx - r.w / 2, x1: r.cx + r.w / 2, y0: r.cy - r.h / 2, y1: r.cy + r.h / 2 };
    /* deeper than 65 cm a box with an X may be a shaft, a lift or an opening in the floor (from 80 cm it is never taken) */
    /* a small, nearly square box with an X is a chair seen from above (its base's arms cross under the seat), a column or a mark, never a cabinet (v1.67.0) */
    if (r.dash) b.dash = true; { const k = layerKind(r.ly); if (k) b.lyr = [r.ly, k]; }
    if (lum.has(r)) b.lum = true;
    if (r.soft) { tables.push({ ...b, kind: 'meeting', soft: r.soft, shape: r.shape, st: r.soft === 'ov' ? 'check' : 'ok', why: r.soft === 'ov' ? `שולחן ישיבות שמצויר ${r.shape === 'ellipse' ? 'כאליפסה' : r.shape === 'oval' ? 'עם קצוות עגולים' : r.shape === 'egg' ? 'בצורת סירה' : 'עם פינות קטומות'}, ${R(L)}×${R(S)} ס״מ: כדאי לוודא את הצורה והמידה` : '' }); continue; }
    if (r.x) { if (S >= 28 && S <= 75 && L >= 40 && L <= 260 && L / S >= 1.2 && !(L <= 75 && L / S < 1.3)) cabs.push({ ...b, st: S < 35 || S > 65 ? 'check' : 'ok', why: S < 35 ? `ארון רדוד, ${R(L)}×${R(S)} ס״מ: אולי ארון כיבוי אש או נישה` : S > 65 ? `ארון עמוק, ${R(L)}×${R(S)} ס״מ: אולי פיר, מעלית או פתח ברצפה` : '' }); continue; }
    if (r.d) b.diag = true;
    if (r.lsh) b.lsh = true;   /* a part of an L-shaped outline (v1.87.0) */
    if (is(L, DW, 1.5) && is(S, DD, 1.5)) tables.push({ ...b, kind: 'desk', st: 'ok', why: '' });
    else if (is(L, DW, 4) && is(S, DD, 4)) tables.push({ ...b, kind: 'desk', st: 'check', why: `מידה לא עגולה: ${R(L)}×${R(S)} ס״מ` });
    else if (L >= 197 && L <= 620 && S >= 85 && S <= 160) tables.push({ ...b, kind: 'meeting', st: 'ok', why: '' });
    /* 205–240 long and 70–85 deep: a big manager's desk, or a meeting table for six (210/80). The chairs decide later: chairs on both long sides make it a meeting table (v1.79.0) */
    else if (L >= 203 && L <= 242 && S >= 68 && S < 85) tables.push({ ...b, kind: 'desk', wide: true, st: 'ok', why: '' });
    /* longer than a desk and shallower than a meeting table (243–620 × 55–85), with a counter's shelf drawn along it (v1.89.0): kept apart as a long table (t.shelfBox).
       The planner keeps it only as a reception counter, when all its chairs are on the side away from the shelf; otherwise it is dropped, as such a box always was */
    else if (L > 242 && L <= 620 && S >= 55 && S < 85 && !r.d && lines && counterShelf(lines, mpp, b)) tables.push({ ...b, kind: 'meeting', shelfBox: true, st: 'check', why: '' });
    /* a box of a row of cupboards drawn with one diagonal each: a cabinet, always marked for a look. One of desk size stays with the desks above (v1.82.0) */
    else if (runs.has(r)) cabs.push({ ...b, st: 'check', run: true, why: `שורה של תיבות צמודות עם אלכסון אחד, ${R(L)}×${R(S)} ס״מ: בחלק מהמשרדים כך מסמנים קיר ארונות. כדאי לוודא שאלה ארונות ולא סבכות או פאנלים` });
    else if (L >= 50 && L <= 160 && S >= 35 && S <= 65.5) rets.push({ ...b, kind: 'ret' });   /* any box standing at the end of a desk, whatever is written in it ("מדפסת"), is its return (owner's rule) */
  }
  /* structure and services (v1.80.0). A box with one diagonal only, a box filled with hatching, or a box with a service word written in it ("פיר", "חשמל", SHAFT, LED):
     as an X box it is never a cabinet, and it is never a return. As a table it is kept apart (t.struct): the planner drops it when no chair is drawn at it, and marks it for a look when one is */
  const struct = [];
  /* how the box is written in the PDF (v1.92.0): one stroked with a dash pattern is something above the floor (wall cupboards, a beam, a lowered ceiling), something hidden
     or furniture of a later stage; one on a layer whose name rules furniture out (ceiling, electricity, structure, stairs, dimensions) is not furniture. Both are treated
     like structure: never a cabinet or a return, and as a table dropped when no chair is drawn at it and marked for a look when one is */
  const offWhy = q => q.lyr ? `מצויר בשכבה "${String(q.lyr[0]).slice(0, 40)}" (${q.lyr[1]}), ולא בשכבה של ריהוט` : q.dash ? 'מצויר בקו מקווקו: כך מסמנים מה שמעל (ארון עליון, קורה, הנמכת תקרה), מה שמוסתר או רהיט של שלב עתידי, ולא רהיט שעומד היום על הרצפה' : '';
  for (let i = cabs.length - 1; i >= 0; i--) { const w = offWhy(cabs[i]); if (w) { struct.push({ ...cabs[i], was: 'cab', off: true, why: w }); cabs.splice(i, 1); } }
  for (let i = rets.length - 1; i >= 0; i--) { const w = offWhy(rets[i]); if (w) { struct.push({ ...rets[i], was: 'ret', off: true, why: w }); rets.splice(i, 1); } }
  /* a box of the ceiling's lattice (v1.97.0): with an X it is a diffuser or a crossed light fitting and never a cabinet; at a desk's end it is not its return;
     of a desk's size (60×120) it is kept apart like structure (t.struct, t.lum): dropped when no chair is drawn at it. When chairs are drawn at half of such boxes and more
     the lattice is a training room, and the planner lets them all be desks again (st0 and why0 keep what was said of them before) */
  for (let i = cabs.length - 1; i >= 0; i--) if (cabs[i].lum) { struct.push({ ...cabs[i], was: 'cab', lum: true, why: LUM_WHY }); cabs.splice(i, 1); }
  for (let i = rets.length - 1; i >= 0; i--) if (rets[i].lum) { struct.push({ ...rets[i], was: 'ret', lum: true, why: LUM_WHY }); rets.splice(i, 1); }
  for (const t of tables) if (t.lum) { t.st0 = t.st; t.why0 = t.why; t.struct = LUM_WHY; t.st = 'check'; t.why = LUM_WHY; }
  if (lines) {
    for (let i = cabs.length - 1; i >= 0; i--) { const w = structWhy(cabs[i], mpp, lines); if (w) { struct.push({ ...cabs[i], was: 'cab', why: w }); cabs.splice(i, 1); } }
    for (let i = rets.length - 1; i >= 0; i--) { const q = rets[i], w = q.diag ? 'תיבה עם אלכסון אחד: סימון של פתח, תעלה או ארון גבוה, ולא שלוחה' : hatchIn(lines.sl, mpp, q) ? 'התיבה ממולאת בקווקוו: עמוד או קטע קיר, ולא שלוחה' : linedIn(lines, mpp, q) ? 'התיבה מלאה בקווים צפופים לאורכה: ארון עד התקרה או נגרות קבועה, ולא שלוחה' : ''; if (w) { struct.push({ ...q, was: 'ret', why: w }); rets.splice(i, 1); } }
  } else for (let i = rets.length - 1; i >= 0; i--) if (rets[i].diag) rets.splice(i, 1);
  for (const t of tables) { if (t.lum) continue; const w = t.diag ? 'תיבה עם אלכסון אחד מפינה לפינה: סימון של פתח, תעלה, סבכה או ארון גבוה, ולא שולחן' : offWhy(t) || structWhy(t, mpp, lines) || (linedIn(lines, mpp, t) ? 'התיבה מלאה בקווים צפופים לאורכה: כך מסמנים ארון עד התקרה או נגרות קבועה, ולא שולחן' : ''); if (w) { t.struct = w; t.st = 'check'; t.why = w; } }
  /* sofas and armchairs (v1.84.0): a box with the strips of a back and two arms inside it is not a table, and neither is a box lying inside it (the seat's own rectangle).
     Sure ones are taken out; unsure ones are kept apart like structure (t.struct): dropped when no chair is drawn at them, marked for a look when one is.
     A small table standing before a sofa's open front, 20–65 cm away and parallel to it, is a coffee table and not a desk. A table with sofas close against both
     its long sides, facing one another, is a meeting booth: kept, marked for a look */
  const sofas = [], coffee = [];
  if (lines) {
    for (const r of rects) { if (r.x || r.d || r.soft) continue; const L = cm(Math.max(r.w, r.h)), S = cm(Math.min(r.w, r.h)); if (L < 60 || L > 420 || S < 55 || S > 120) continue;
      const hz = r.w >= r.h, b = { cx: r.cx, cy: r.cy, L: L / 100, S: S / 100, ux: hz ? 1 : 0, uy: hz ? 0 : 1, x0: r.cx - r.w / 2, x1: r.cx + r.w / 2, y0: r.cy - r.h / 2, y1: r.cy + r.h / 2 };
      const f = sofaIn(lines, mpp, b); if (f) sofas.push({ ...b, kind: 'sofa', ...f }); }
    if (sofas.length) { const e = .03 / mpp, inside = (t, f) => t.x0 > f.x0 - e && t.x1 < f.x1 + e && t.y0 > f.y0 - e && t.y1 < f.y1 + e;
      for (let i = tables.length - 1; i >= 0; i--) { const t = tables[i]; if (t.soft) continue; const f = sofas.find(f => f.strong && inside(t, f)) || sofas.find(f => inside(t, f)); if (!f) continue;
        if (f.strong) { tables.splice(i, 1); continue; }
        if (!t.struct) { const w = f.u ? 'בתוך התיבה מצויר פס לאורך שלושה צדדים (גב ושתי משענות יד): ספה או כורסה, ולא שולחן' : 'בתוך התיבה פס לאורך צד אחד וקווים שמחלקים אותה למושבים שווים: אולי ספסל או ספה, ולא שולחן'; t.struct = w; t.st = 'check'; t.why = w; } }
      for (let i = rets.length - 1; i >= 0; i--) if (sofas.some(f => f.strong && inside(rets[i], f))) rets.splice(i, 1);
      const U = sofas.filter(f => f.u), par = (t, f) => (t.ux === 1) === (f.back === 'top' || f.back === 'bot');
      for (let i = tables.length - 1; i >= 0; i--) { const t = tables[i]; if (t.soft || t.struct) continue;
        if (t.kind === 'desk' && t.L <= 1.45 && t.S <= .75) { const f = sofaFront(U, mpp, t, .2, .65); if (f && (t.L / t.S < 1.3 || par(t, f))) { coffee.push(t); tables.splice(i, 1); continue; } }
        const by = U.filter(f => par(t, f) && sofaFront([f], mpp, t, -.06, .25)), opp = { top: 'bot', bot: 'top', lef: 'rig', rig: 'lef' };
        if (by.some(f => by.some(o => o.back === opp[f.back]))) { t.booth = true; t.st = 'check'; t.why = 'שולחן בין שתי ספות שעומדות פנים אל פנים: תא ישיבה (בות\'), ולא שולחן עבודה או שולחן ישיבות רגיל'; } } } }
  /* a "meeting table" that is really a group of desks standing face to face: its rectangle is filled by desk-sized boxes (two and more), or cut by lines
     running right across it into desk-sized cells. The big rectangle is dropped and the cells are the desks (owner's rule) */
  { const deskLike = (l, s2) => l >= 85 && l <= 205 && s2 >= 55 && s2 <= 92, e = .04 / mpp;
    /* the same for a desk-sized box: two 90×65 cells back to back with a screen between them make a 137×90 box that is not one desk (v1.79.0) */
    for (const m of tables.filter(t => t.kind === 'desk')) { const inn = rects.filter(r => !r.x && r.cx - r.w / 2 > m.x0 - e && r.cx + r.w / 2 < m.x1 + e && r.cy - r.h / 2 > m.y0 - e && r.cy + r.h / 2 < m.y1 + e && Math.abs(r.w * r.h - (m.x1 - m.x0) * (m.y1 - m.y0)) > (m.x1 - m.x0) * (m.y1 - m.y0) * .15 && deskLike(cm(Math.max(r.w, r.h)), cm(Math.min(r.w, r.h))));
      const apart = inn.filter((r, i) => !inn.slice(0, i).some(o => Math.hypot(o.cx - r.cx, o.cy - r.cy) * mpp < .3)); if (apart.length >= 2) m.drop = true; }
    /* the cells of a slab read by benchCells (v1.88.0): desks of one shared bench, always marked for a look */
    let slabN = 0; const addCells = (cs, bx) => { const id = ++slabN, n = cs.length, SL = R(cm(Math.max(bx.x1 - bx.x0, bx.y1 - bx.y0))), SS = R(cm(Math.min(bx.x1 - bx.x0, bx.y1 - bx.y0)));
      for (const c of cs) { const w = c[2] - c[0], h = c[3] - c[1], cx = (c[0] + c[2]) / 2, cy = (c[1] + c[3]) / 2; if (tables.some(t => t.kind === 'desk' && !t.drop && Math.hypot(t.cx - cx, t.cy - cy) * mpp < .15)) continue;
        const L = cm(Math.max(w, h)), S = cm(Math.min(w, h)), hz = w >= h;
        tables.push({ cx, cy, L: L / 100, S: S / 100, ux: hz ? 1 : 0, uy: hz ? 0 : 1, x0: c[0], x1: c[2], y0: c[1], y1: c[3], kind: 'desk', cell: true, slab: id, st: 'check',
          why: `עמדה ${R(L)}×${R(S)} ס״מ מתוך משטח אחד ארוך (${SL}×${SS} ס״מ) שמחולק בקווים ל-${n} עמדות: שולחן משותף שמצויר בלי מלבן לכל עמדה. כדאי לוודא שאלה עמדות עבודה` }); } };
    for (const m of tables.filter(t => t.kind === 'meeting')) {
      const inn = rects.filter(r => !r.x && r.cx - r.w / 2 > m.x0 - e && r.cx + r.w / 2 < m.x1 + e && r.cy - r.h / 2 > m.y0 - e && r.cy + r.h / 2 < m.y1 + e && deskLike(cm(Math.max(r.w, r.h)), cm(Math.min(r.w, r.h))));
      const W = m.x1 - m.x0, H = m.y1 - m.y0;
      /* two desk-sized boxes inside it, lying apart from one another: the rectangle is the outline of a group of desks (also when it was closed across the gap between two groups) */
      const apart = inn.filter((r, i) => !inn.slice(0, i).some(o => Math.hypot(o.cx - r.cx, o.cy - r.cy) * mpp < .3));
      if (apart.length >= 2) { m.drop = true; continue; }
      if (!lines) continue;
      const xs = [...new Set((lines.vs || []).filter(([x, a, b]) => x > m.x0 + e * 3 && x < m.x1 - e * 3 && a < m.y0 + H * .06 && b > m.y1 - H * .06).map(l => Math.round(l[0])))].sort((a, b) => a - b).filter((x, i, A) => !i || x - A[i - 1] > e * 3);
      const ys = [...new Set((lines.hs || []).filter(([y, a, b]) => y > m.y0 + e * 3 && y < m.y1 - e * 3 && a < m.x0 + W * .06 && b > m.x1 - W * .06).map(l => Math.round(l[0])))].sort((a, b) => a - b).filter((y, i, A) => !i || y - A[i - 1] > e * 3);
      /* no whole line cuts it into desks: the stricter reading of a bench slab, whose lines across may stop at the trunking (v1.88.0) */
      const slab = () => { if (m.soft || m.struct || m.booth) return; const bc = benchCells(lines, mpp, m); if (bc) { m.drop = true; addCells(bc, m); } };
      if (!xs.length && !ys.length) { slab(); continue; }
      const X = [m.x0, ...xs, m.x1], Y = [m.y0, ...ys, m.y1], cells = [];
      for (let i = 0; i + 1 < X.length; i++) for (let j = 0; j + 1 < Y.length; j++) cells.push([X[i], Y[j], X[i + 1], Y[j + 1]]);
      /* the cells of desk size are the desks (two and more); a wider cell between them is the gap between two groups, closed by lines that happen to line up */
      const dc = cells.filter(c => deskLike(cm(Math.max(c[2] - c[0], c[3] - c[1])), cm(Math.min(c[2] - c[0], c[3] - c[1]))));
      if (dc.length < 2) { slab(); continue; }
      m.drop = true; const sid = ++slabN;   /* cells of one slab: the planner pairs them also across the slab's cable trunking (v1.88.0) */
      for (const c of dc) { const w = c[2] - c[0], h = c[3] - c[1], cx = (c[0] + c[2]) / 2, cy = (c[1] + c[3]) / 2; if (tables.some(t => t.kind === 'desk' && Math.hypot(t.cx - cx, t.cy - cy) * mpp < .15)) continue;
        const L = cm(Math.max(w, h)), S = cm(Math.min(w, h)), hz = w >= h, std = is(L, DW, 1.5) && is(S, DD, 1.5);
        tables.push({ cx, cy, L: L / 100, S: S / 100, ux: hz ? 1 : 0, uy: hz ? 0 : 1, x0: c[0], x1: c[2], y0: c[1], y1: c[3], kind: 'desk', slab: sid, st: std ? 'ok' : 'check', why: std ? '' : `מידה לא עגולה: ${R(L)}×${R(S)} ס״מ` }); } }
    /* a slab too long (over 6.2 m) or too deep (over 1.6 m) for a meeting table was no table at all until now: the same strict reading (v1.88.0) */
    if (lines) for (const r of rects) { if (r.x || r.d || r.soft || r.lsh) continue; const L = cm(Math.max(r.w, r.h)), S = cm(Math.min(r.w, r.h));
      if (L > 1500 || S < 110 || S > 200 || (L <= 620 && S <= 160)) continue;
      const bx = { x0: r.cx - r.w / 2, x1: r.cx + r.w / 2, y0: r.cy - r.h / 2, y1: r.cy + r.h / 2 };
      const bc = benchCells(lines, mpp, bx); if (bc) addCells(bc, bx); }
    for (let i = tables.length - 1; i >= 0; i--) if (tables[i].drop) tables.splice(i, 1); }
  /* a sink drawn in a table (a small box with a round tap or drain in it) makes it a kitchen island or a bar with a sink: never a meeting table or a desk (owner's rule, v1.79.0) */
  if (lines && lines.curves) for (const t of tables) { if (t.drop) continue;
    t.sink = rects.some(q => { const ql = cm(Math.max(q.w, q.h)), qs = cm(Math.min(q.w, q.h)); if (ql < 30 || ql > 100 || qs < 25 || qs > 70 || q.w * q.h > (t.x1 - t.x0) * (t.y1 - t.y0) * .35) return false;
      if (!(q.cx - q.w / 2 > t.x0 - 1 && q.cx + q.w / 2 < t.x1 + 1 && q.cy - q.h / 2 > t.y0 - 1 && q.cy + q.h / 2 < t.y1 + 1)) return false;
      return lines.curves.some(c => c[3] && c[2] * mpp < .12 && Math.abs(c[0] - q.cx) < q.w / 2 && Math.abs(c[1] - q.cy) < q.h / 2); }); }
  /* kitchens and wash basins (v1.85.0). A table with two bowls in it, or a bowl and a hob, is a kitchen worktop or a vanity top: taken out like the table with a sink (v1.79.0).
     One bowl, a hob alone, or the name of an appliance or a sink written in the box: kept apart like structure (t.struct), dropped when no chair is drawn at it and marked for a look when one is.
     A box with a bowl or a hob standing at a desk's end is not its return. A table standing against a sure worktop (edge to edge, within 6 cm) is the same run of worktop */
  const wet = [];
  if (lines) { const g6 = .06 / mpp, tch = (a, z) => a.x0 - g6 < z.x1 && z.x0 - g6 < a.x1 && a.y0 - g6 < z.y1 && z.y0 - g6 < a.y1, e2 = .02 / mpp;
    const wWhy = w => w.bowls && w.rings ? 'בתוך התיבה מצוירים כיור וכיריים: משטח מטבח, ולא שולחן' : w.bowls >= 2 ? 'בתוך התיבה מצוירים שני כיורים או יותר: משטח מטבח או משטח כיורים, ולא שולחן'
      : w.bowls ? 'בתוך התיבה מצוירת צורה מעוגלת עם נקודת ניקוז: אולי כיור (משטח מטבח או כיור רחצה), ולא שולחן' : `בתוך התיבה מצוירות ${w.rings} טבעות צמודות: אולי כיריים של משטח מטבח, ולא שולחן`;
    for (const t of tables) { if (t.drop || t.soft) continue; const w = wetIn(lines, mpp, t);
      if (w) { if (w.sure || t.sink) { t.sink = true; wet.push({ ...t, ...w, sure: true }); } else { wet.push({ ...t, ...w }); if (!t.struct) { t.struct = wWhy(w); t.st = 'check'; t.why = t.struct; } }
        struct.push({ ...t, was: 'ret', why: wWhy(w).replace('ולא שולחן', 'ולא שלוחה') }); continue; }   /* its edge is not a neighbour desk's return drawn as one line either */
      if (t.sink) { wet.push({ ...t, bowls: 1, rings: 0, sure: true }); struct.push({ ...t, was: 'ret', why: 'בתוך התיבה מצויר כיור: משטח מטבח, ולא שלוחה' }); continue; }
      if (t.struct) continue;
      const k = (lines.texts || []).find(q => q[0] > t.x0 - e2 && q[0] < t.x1 + e2 && q[1] > t.y0 - e2 && q[1] < t.y1 + e2 && kitchenWord(q[2]));
      if (k) { t.struct = `כתוב בתוך התיבה "${k[2]}": מכשיר מטבח, כיור או משטח מטבח, ולא שולחן`; t.st = 'check'; t.why = t.struct; } }
    for (let i = rets.length - 1; i >= 0; i--) { const q = rets[i], w = wetIn(lines, mpp, q); if (!w) continue;
      wet.push({ ...q, ...w }); struct.push({ ...q, was: 'ret', why: wWhy(w).replace('ולא שולחן', 'ולא שלוחה') }); rets.splice(i, 1); }
    const sure = wet.filter(q => q.sure);
    if (sure.length) for (const t of tables) { if (t.drop || t.soft || t.sink || t.struct) continue;
      if (sure.some(q => tch(q, t) && !(q.x0 > t.x0 - e2 && q.x1 < t.x1 + e2 && q.y0 > t.y0 - e2 && q.y1 < t.y1 + e2) && !(t.x0 > q.x0 - e2 && t.x1 < q.x1 + e2 && t.y0 > q.y0 - e2 && t.y1 < q.y1 + e2))) {
        t.struct = 'התיבה צמודה למשטח שמצוירים בו כיור או כיריים: כנראה המשך של משטח המטבח, ולא שולחן'; t.st = 'check'; t.why = t.struct; } }
    /* an X box with the name of an appliance written in it (a fridge or a tall unit drawn with an X) is not a cabinet */
    for (let i = cabs.length - 1; i >= 0; i--) { const c = cabs[i]; if (c.x0 === undefined) continue;
      const k = (lines.texts || []).find(q => q[0] > c.x0 - e2 && q[0] < c.x1 + e2 && q[1] > c.y0 - e2 && q[1] < c.y1 + e2 && kitchenWord(q[2]));
      if (k) { struct.push({ ...c, was: 'cab', why: `כתוב בתוך התיבה "${k[2]}": מכשיר מטבח, ולא ארון` }); cabs.splice(i, 1); } } }
  /* rugs and planters (v1.95.0). A table-sized box with the name of a rug or a planter written in it, or a meeting-sized box with a piece of furniture standing well inside
     it, is kept apart like structure (t.struct): dropped when no chair is drawn at it, marked for a look when one is. A box at a desk's end filled with plants is not its return */
  if (lines) { const e2 = .02 / mpp;
    for (const t of tables) { if (t.drop || t.struct || t.sink) continue;
      const k = (lines.texts || []).map(q => q[0] > t.x0 - e2 && q[0] < t.x1 + e2 && q[1] > t.y0 - e2 && q[1] < t.y1 + e2 ? [q, decorWord(q[2])] : null).find(v => v && v[1]);
      /* the words of one note are often written as separate pieces: a floor-finish word on the same line, up to 2 m away, makes it a note about the floor */
      if (k && k[1] === 'rug' && lines.texts.some(q => q !== k[0] && Math.abs(q[1] - k[0][1]) * mpp < .12 && Math.abs(q[0] - k[0][0]) * mpp < 2 && floorNote(q[2]))) continue;
      if (k) { t.struct = `כתוב בתוך התיבה "${k[0][2]}": ${k[1] === 'rug' ? 'שטיח' : 'עציץ או אדנית'}, ולא שולחן`; t.decor = k[1]; t.st = 'check'; t.why = t.struct; continue; }
      if (t.kind !== 'meeting' || t.shelfBox || t.booth) continue; const on = rugOn(rects, lines.rounds, mpp, t);
      if (on) { t.struct = `בתוך התיבה עומד ${on === 'round' ? 'שולחן עגול' : 'רהיט נוסף'}, רחוק מכל ארבעת הקצוות שלה: אולי שטיח או קו מתאר של אזור, ולא שולחן אחד גדול`; t.decor = 'rug'; t.st = 'check'; t.why = t.struct; } }
    if (lines.curves) for (let i = rets.length - 1; i >= 0; i--) { const q = rets[i], n = plantsIn(lines.curves, mpp, q); if (!n) continue;
      struct.push({ ...q, was: 'ret', decor: 'plant', why: 'התיבה מלאה לכל אורכה בצורות מעוגלות (צמחים): אדנית, ולא שלוחה' }); rets.splice(i, 1); } }
  /* phone booths and office pods (v1.96.0). The shell of a booth is not a meeting table, and the benches and the small table inside it are not desks: each is kept apart
     like structure (t.struct): dropped when no chair is drawn at it, marked for a look when one is. A return-sized box inside a shell (the shelf of a phone booth) is no return */
  if (lines) { const e2 = .02 / mpp, shells = podShells(rects, mpp, lines.curves, lines.texts), inS = (q, s2) => q.x0 > s2.x0 - e2 && q.x1 < s2.x1 + e2 && q.y0 > s2.y0 - e2 && q.y1 < s2.y1 + e2;
    const isS = (q, s2) => Math.abs(q.x0 - s2.x0) < e2 && Math.abs(q.x1 - s2.x1) < e2 && Math.abs(q.y0 - s2.y0) < e2 && Math.abs(q.y1 - s2.y1) < e2;
    for (const t of tables) { if (t.drop || t.struct || t.sink) continue;
      const k = (lines.texts || []).find(q => q[0] > t.x0 - e2 && q[0] < t.x1 + e2 && q[1] > t.y0 - e2 && q[1] < t.y1 + e2 && podWord(q[2]));
      if (k) { t.struct = `כתוב בתוך התיבה "${k[2]}": תא טלפון או תא אקוסטי, ולא שולחן`; t.pod = 'name'; t.st = 'check'; t.why = t.struct; continue; }
      const own = shells.find(s2 => isS(t, s2));
      if (own) { t.struct = 'בצד של התיבה עומדת דלת שנפתחת החוצה: תא טלפון, תא אקוסטי או חדר קטן, ולא שולחן'; t.pod = 'door'; t.st = 'check'; t.why = t.struct; continue; }
      const s2 = shells.find(q => inS(t, q));
      if (s2) { t.struct = s2.by === 'name' ? `התיבה עומדת בתוך תא שכתוב בו "${s2.txt}": ספסל או מדף של תא אקוסטי, ולא שולחן` : 'התיבה עומדת בתוך תא קטן שדלת שלו נפתחת החוצה: ספסל או מדף של תא טלפון או תא אקוסטי, ולא שולחן'; t.pod = 'in'; t.st = 'check'; t.why = t.struct; } }
    if (shells.length) for (let i = rets.length - 1; i >= 0; i--) { const q = rets[i]; if (!shells.some(s2 => inS(q, s2))) continue;
      struct.push({ ...q, was: 'ret', pod: 'in', why: 'התיבה עומדת בתוך תא טלפון או תא אקוסטי: מדף או ספסל של התא, ולא שלוחה' }); rets.splice(i, 1); } }
  /* a box drawn inside another of nearly the same size (an outline and its inner line) is one table */
  tables.sort((a, z) => z.L * z.S - a.L * a.S);
  const T = tables.filter((t, i) => !tables.slice(0, i).some(o => Math.hypot(o.cx - t.cx, o.cy - t.cy) * mpp < .1));
  /* chairs drawn as boxes (v1.67.0): never a return, and a cabinet does not stand on one */
  const seats = lines ? boxChairs(lum.size ? rects.filter(r => !lum.has(r)) : rects, mpp, lines, T) : [];   /* a 60×60 light fitting is not a chair drawn as a box (v1.97.0) */
  if (seats.length) { const on = o => seats.some(c => Math.abs(c.cx - o.cx) < c.w / 2 && Math.abs(c.cy - o.cy) < c.h / 2);
    for (let i = rets.length - 1; i >= 0; i--) if (on(rets[i])) rets.splice(i, 1);
    for (let i = cabs.length - 1; i >= 0; i--) if (on(cabs[i])) cabs.splice(i, 1); }
  /* an X drawn without a closed box of its own (its sides are a wall, a desk's end or lines drawn in pieces): two diagonals spanning the same rectangle.
     Still the owner's cabinet mark (v1.79.0, the cabinet beside the reception counter of the יעל תקשורת drawing) */
  if (lines && lines.sl) { const K = 4, idx = new Map(), bbx = q => [Math.min(q[0], q[2]), Math.min(q[1], q[3]), Math.max(q[0], q[2]), Math.max(q[1], q[3])], key = b => b.map(v => Math.round(v / K)).join(',');
    const pos = [], neg = []; lines.sl.forEach(q => { const len = Math.hypot(q[2] - q[0], q[3] - q[1]) * mpp; if (len < .5 || len > 2.8) return; ((q[2] - q[0]) * (q[3] - q[1]) > 0 ? pos : neg).push(q); });
    neg.forEach(q => { const b = bbx(q); b.off = q.dash || layerKind(q.ly) ? 1 : 0; idx.set(key(b), b); });
    const more = [];
    for (const q of pos) { const b = bbx(q); let hit = null;
      for (let i = -1; i <= 1 && !hit; i++) for (let j = -1; j <= 1 && !hit; j++) for (let k = -1; k <= 1 && !hit; k++) for (let l = -1; l <= 1 && !hit; l++) { const kk = [Math.round(b[0] / K) + i, Math.round(b[1] / K) + j, Math.round(b[2] / K) + k, Math.round(b[3] / K) + l].join(','); if (idx.has(kk)) hit = idx.get(kk); }
      if (!hit) continue;
      const x0 = (b[0] + hit[0]) / 2, y0 = (b[1] + hit[1]) / 2, x1 = (b[2] + hit[2]) / 2, y1 = (b[3] + hit[3]) / 2, w = cm(x1 - x0), h = cm(y1 - y0), L = Math.max(w, h), S = Math.min(w, h);
      if (S < 28 || S > 75 || L < 40 || L > 260 || L / S < 1.2) continue;
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; if (cabs.concat(more).some(c => Math.hypot(c.cx - cx, c.cy - cy) * mpp < .15)) continue;
      /* an X drawn in dashes, or on a layer that rules furniture out, is not a cabinet also without a closed box; it is remembered, so that the picture does not bring it back (v1.93.0) */
      if (hit.off || q.dash || layerKind(q.ly)) { struct.push({ cx, cy, L: L / 100, S: S / 100, x0, x1, y0, y1, was: 'cab', off: true, why: q.dash || !layerKind(q.ly) ? 'X שמצויר בקו מקווקו, או בשכבה שאינה של ריהוט: לא ארון' : `מצויר בשכבה "${String(q.ly).slice(0, 40)}" (${layerKind(q.ly)}), ולא בשכבה של ריהוט` }); continue; }
      if (struct.some(c => c.off && c.was === 'cab' && Math.hypot(c.cx - cx, c.cy - cy) * mpp < .15)) continue;   /* its box was ruled out by its dashes or its layer (v1.92.0) */
      /* hatching is many strokes, a cabinet only its two */
      const n = lines.sl.filter(o => { const mx = (o[0] + o[2]) / 2, my = (o[1] + o[3]) / 2; return mx > x0 + 2 && mx < x1 - 2 && my > y0 + 2 && my < y1 - 2; }).length; if (n > 3) continue;
      if (T.some(t => cx > t.x0 && cx < t.x1 && cy > t.y0 && cy < t.y1)) continue;
      const hz = w >= h; more.push({ cx, cy, L: L / 100, S: S / 100, ux: hz ? 1 : 0, uy: hz ? 0 : 1, x0, x1, y0, y1, st: S > 65 ? 'check' : 'ok', why: S > 65 ? `ארון עמוק, ${R(L)}×${R(S)} ס״מ: אולי פיר, מעלית או פתח ברצפה` : '', open: true }); }
    /* an X labelled as a shaft or a service is not a cabinet, also when its box is not closed (v1.80.0) */
    cabs.push(...more.filter(c => { const w = structWhy(c, mpp, lines); if (w) struct.push({ ...c, was: 'cab', why: w }); return !w; })); }
  /* a cabinet is drawn with straight lines only. Three curved pieces and more inside an X box (rounded corners, a back, arms) say a chair: marked for a look */
  if (lines && lines.curves) for (const c of cabs) { if (c.x0 === undefined || c.st !== 'ok') continue; const g = .02 / mpp;
    const k = lines.curves.filter(q => q[3] && q[2] * mpp <= .7 && q[0] > c.x0 + g && q[0] < c.x1 - g && q[1] > c.y0 + g && q[1] < c.y1 - g).length;
    if (k >= 3) { c.st = 'check'; c.why = 'יש בתוך התיבה קווים מעוגלים: אולי כיסא או כורסה ולא ארון'; } }
  /* an X box inside a closed frame 6–30 cm clear of it all round: maybe a lift or a shaft with its walls drawn. Marked for a look, never dropped (v1.82.0) */
  for (const c of cabs) { if (c.st !== 'ok' || c.run || c.door) continue; if (framedBy(rects, mpp, c)) { c.st = 'check'; c.why = 'תיבת X בתוך מסגרת סגורה נוספת: אולי מעלית או פיר עם דפנות, ולא ארון'; } }
  /* a return touches the end of a desk at a right angle; touching two desks, it is not clear whose it is */
  const gap = .06 / mpp, touch = (a, z) => a.x0 - gap < z.x1 && z.x0 - gap < a.x1 && a.y0 - gap < z.y1 && z.y0 - gap < a.y1;
  for (const r of rets) {
    /* an L: the return stands at one end of the desk and reaches out beyond its depth */
    const atEnd = t => { const al = Math.abs((r.cx - t.cx) * t.ux + (r.cy - t.cy) * t.uy) * mpp, ac = Math.abs((r.cx - t.cx) * -t.uy + (r.cy - t.cy) * t.ux) * mpp;
      return al >= t.L / 2 - r.S - .05 && al <= t.L / 2 + .05 && ac >= t.S / 2 + r.L * .3 - .05; };
    const ds = T.filter(t => t.kind === 'desk' && t.ux !== r.ux && touch(t, r) && atEnd(t)); if (!ds.length) continue;
    ds.sort((a, z) => Math.hypot(a.cx - r.cx, a.cy - r.cy) - Math.hypot(z.cx - r.cx, z.cy - r.cy)); const d = ds[0];
    if (d.ret) { d.st = 'check'; d.why = 'נוגעות בו שתי שלוחות'; continue; }
    d.ret = r; r.desk = d;
    if (ds.length > 1) { d.st = 'check'; d.why = `שלוחה ${Math.round(r.L * 100)} ס״מ שנוגעת בשני שולחנות: שויכה לקרוב`; }
  }
  /* a desk read from an L-shaped outline (v1.87.0) is always marked for a look: the same outline is drawn for a kitchen run, an L-shaped counter or a bench.
     The planner drops it when no chair is drawn at it in a plan that draws chairs */
  for (const t of T) { if (!t.lsh || t.kind !== 'desk' || t.struct) continue; t.st = 'check';
    t.why = t.ret ? `שולחן ושלוחה שמצוירים בקו מתאר אחד בצורת ר: שולחן ${R(t.L * 100)}×${R(t.S * 100)} ס״מ ושלוחה ${R(t.ret.L * 100)}×${R(t.ret.S * 100)} ס״מ. כדאי לוודא שזה שולחן עבודה ולא משטח מטבח, דלפק או ספסל`
      : `חלק מקו מתאר בצורת ר, ${R(t.L * 100)}×${R(t.S * 100)} ס״מ, והחלק השני לא נלקח כשלוחה: כדאי לוודא שזה שולחן`; }
  /* an X box lying wholly inside a desk's outline and taking up to 45% of it (v1.87.0): the desk's drawer pedestal drawn through the top, not a cabinet standing
     by itself. It is not offered. A bigger one (a cabinet drawn with a double outline) is left as it was */
  { const e = .03 / mpp; for (let i = cabs.length - 1; i >= 0; i--) { const c = cabs[i]; if (c.x0 === undefined || c.run || c.door) continue;
      const t = T.find(t => t.kind === 'desk' && !t.struct && c.x0 > t.x0 - e && c.x1 < t.x1 + e && c.y0 > t.y0 - e && c.y1 < t.y1 + e); if (!t || c.L * c.S > t.L * t.S * .45) continue;
      struct.push({ ...c, was: 'cab', why: 'תיבת X בתוך קו המתאר של שולחן: ארגז המגירות של השולחן שמצויר דרך הפלטה, ולא ארון נפרד' }); cabs.splice(i, 1); t.ped = true; } }
  /* frameless partitions: thin panels (1.5–9 cm) touching a desk or its return: the screens of an open space. Drawn as thin boxes or as pairs of lines */
  const parts = [], pg = .08 / mpp, near = (a, z) => a.x0 - pg < z.x1 && z.x0 - pg < a.x1 && a.y0 - pg < z.y1 && z.y0 - pg < a.y1;
  const desks = T.filter(t => t.kind === 'desk'), owners = desks.concat(rets.filter(r => r.desk));
  for (const q of rects.concat(thinPairs)) {
    const L = cm(Math.max(q.w, q.h)), S = cm(Math.min(q.w, q.h)); if (S < 2.8 || S > 9 || L < 45 || L > 400) continue;
    const b = { cx: q.cx, cy: q.cy, L: L / 100, S: S / 100, ux: q.w >= q.h ? 1 : 0, uy: q.w >= q.h ? 0 : 1, x0: q.cx - q.w / 2, x1: q.cx + q.w / 2, y0: q.cy - q.h / 2, y1: q.cy + q.h / 2 };
    const by = owners.filter(o => near(o, b)); if (!by.length) continue;
    /* a screen belongs to its desks: either it runs along them (most of its length beside a desk), or it closes a desk's end and reaches no further than
       the desk's depth plus a chair. A room's glass wall that only touches a desk with its end is neither */
    const along = by.filter(o => o.ux === b.ux && o.kind === 'desk').reduce((k, o) => k + Math.max(0, Math.min(b.ux ? b.x1 : b.y1, o.ux ? o.x1 : o.y1) - Math.max(b.ux ? b.x0 : b.y0, o.ux ? o.x0 : o.y0)), 0) * mpp;
    /* a screen closing the ends of one desk or of a row of desks side by side: no longer than their depths together plus a chair, starting at their edge line */
    const perp = by.filter(o => o.kind === 'desk' && o.ux !== b.ux), endCap = perp.length > 0 && b.L <= perp.reduce((k, o) => k + o.S, 0) + .75 && (() => {
      const plo = b.ux ? b.x0 : b.y0, phi = b.ux ? b.x1 : b.y1, d0 = Math.min(...perp.map(o => b.ux ? o.x0 : o.y0)), d1 = Math.max(...perp.map(o => b.ux ? o.x1 : o.y1));
      return Math.min(d0 - plo, phi - d1) * mpp < .15; })();   /* a room wall runs past the desks on both sides */
    if (along < .5 * b.L && !endCap) continue;
    /* a line running through a desk (along its band) is part of the drawing of the desk, not a screen */
    if (desks.some(d => d.ux === b.ux && Math.abs(d.ux ? b.cy - d.cy : b.cx - d.cx) * mpp < d.S / 2 - .03 && Math.min(b.ux ? b.x1 : b.y1, d.ux ? d.x1 : d.y1) - Math.max(b.ux ? b.x0 : b.y0, d.ux ? d.x0 : d.y0) > 0)) continue;
    /* the inside of a desk is not a panel: a panel lies along an edge, mostly outside the desk */
    if (desks.some(d => b.cx > d.x0 + pg && b.cx < d.x1 - pg && b.cy > d.y0 + pg && b.cy < d.y1 - pg)) continue;
    /* the same panel read twice (its two outlines, or an outline with a desk edge): parallel, within 10 cm, overlapping. Keep the longer */
    const across = (p, q) => p.ux ? Math.abs(p.cy - q.cy) : Math.abs(p.cx - q.cx), lo = p => p.ux ? p.x0 : p.y0, hi = p => p.ux ? p.x1 : p.y1;
    const twin = parts.find(p => p.ux === b.ux && across(p, b) * mpp < .1 && Math.min(hi(p), hi(b)) - Math.max(lo(p), lo(b)) > .5 * Math.min(hi(p) - lo(p), hi(b) - lo(b)));
    if (twin) { if (b.L > twin.L) Object.assign(twin, b, { by }); continue; }
    parts.push({ ...b, by });
  }
  parts.forEach(p => { const span = p.by.reduce((k, o) => k + o.L, 0) + .5, long = p.L > span + .6; p.st = long ? 'check' : 'ok'; p.why = long ? `קו דק ארוך (${R(p.L * 100)} ס״מ) ליד שולחן: אולי קיר זכוכית ולא מחיצה` : ''; delete p.by; });
  parts.forEach(p => { p.desks = desks.filter(d => d.ux === p.ux && near(d, p)); });
  /* a return drawn without a box of its own: its inner edge is one line that leaves the desk's long edge at a right angle, 35–65 cm in from the desk's end,
     and runs 50–160 cm out (the wall or the desk close the other sides). Only for desks that have no return yet */
  if (lines) for (const t of desks) { if (t.ret) continue;
    const perp = t.ux ? lines.vs : lines.hs, tol = .025 / mpp, a0 = t.ux ? t.x0 : t.y0, a1 = t.ux ? t.x1 : t.y1, e0 = t.ux ? t.y0 : t.x0, e1 = t.ux ? t.y1 : t.x1, found = [];
    for (const [c, lo, hi] of perp) { if (c < a0 || c > a1) continue;
      const fromEnd = Math.min(c - a0, a1 - c) * mpp; if (fromEnd < .35 || fromEnd > .65) continue;
      let side = 0, len = 0; if (Math.abs(lo - e1) < tol) { side = 1; len = hi - lo; } else if (Math.abs(hi - e0) < tol) { side = -1; len = hi - lo; } else continue;
      len *= mpp; if (len < .5 || len > 1.6) continue;
      if (dimLine(lines, mpp, !t.ux, c, lo, hi)) continue;   /* a dimension line leaving the desk's edge (the width of the passage beside it) is not the edge of a return (v1.90.0) */
      const endSgn = c - a0 < a1 - c ? -1 : 1, mid = (endSgn < 0 ? a0 : a1) - endSgn * fromEnd / 2 / mpp, out = (side > 0 ? e1 : e0) + side * len / 2 / mpp;
      const fx = t.ux ? mid : out, fy = t.ux ? out : mid;
      /* the edge or the inner lines of a box already set aside as structure or joinery (one diagonal, hatching, close lines) are not a return either (v1.82.0) */
      { const q = struct.find(q => q.was === 'ret' && fx > q.x0 - tol && fx < q.x1 + tol && fy > q.y0 - tol && fy < q.y1 + tol); if (q) { if (t.st === 'ok') { t.st = 'check'; t.why = 'בקצה השולחן עומדת תיבה שלא נלקחה כשלוחה. ' + q.why; } continue; } }
      found.push({ kind: 'ret', cx: fx, cy: fy, L: len, S: fromEnd, ux: t.ux ? 0 : 1, uy: t.ux ? 1 : 0, desk: t, line: true }); }
    /* the same edge may be drawn twice; two different candidates leave it open */
    const uniq = found.filter((r, i) => !found.slice(0, i).some(o => Math.hypot(o.cx - r.cx, o.cy - r.cy) * mpp < .12));
    if (uniq.length === 1) { t.ret = uniq[0]; rets.push(uniq[0]); if (t.st === 'ok') { t.st = 'check'; t.why = `שלוחה ${R(uniq[0].L * 100)}×${R(uniq[0].S * 100)} ס״מ לפי קו אחד בשרטוט, בלי מלבן משלה: כדאי לוודא`; } }
    else if (uniq.length > 1 && t.st === 'ok') { t.st = 'check'; t.why = 'יש כמה קווים שיכולים להיות שלוחה: לא ברור איזו'; } }
  /* a return that goes in under the desk: a line crosses the whole depth of the desk, 30–65 cm in from the end where the return stands.
     The top then rides on the return's cabinet: a manager's desk. When the same line carries on out of the desk, that part is the return itself */
  if (lines) for (const t of desks) {
    const perp = t.ux ? lines.vs : lines.hs, tol = .03 / mpp, a0 = t.ux ? t.x0 : t.y0, a1 = t.ux ? t.x1 : t.y1, e0 = t.ux ? t.y0 : t.x0, e1 = t.ux ? t.y1 : t.x1;
    for (const [c, lo, hi] of perp) { if (c < a0 || c > a1) continue;
      const fromEnd = Math.min(c - a0, a1 - c) * mpp; if (fromEnd < .3 || fromEnd > .65) continue;
      /* how far the line runs inside the desk, and how far out of it: in by 12 cm or more and out by 40 cm or more (or right across) */
      const inside = (Math.min(hi, e1) - Math.max(lo, e0)) * mpp, across = lo <= e0 + tol && hi >= e1 - tol, outMax = Math.max(hi - e1, e0 - lo) * mpp;
      /* with a return box already found outside the desk, its side edge carrying on into the desk is enough: the line starts at the desk's edge on the return's side, in line with the box's edge */
      const r0 = t.ret, rs = r0 && !r0.line && r0.x0 !== undefined ? Math.sign(t.ux ? r0.cy - t.cy : r0.cx - t.cx) : 0, rEdge = r0 && rs ? (t.ux ? [r0.x0, r0.x1] : [r0.y0, r0.y1]) : null;
      const cont = !!rEdge && inside >= .12 && rEdge.some(v => Math.abs(v - c) < tol) && (rs > 0 ? hi >= e1 - tol : lo <= e0 + tol);
      if (!(across || cont || (inside >= .12 && outMax >= .4)) || (hi - lo) * mpp > t.S + 1.7) continue;   /* a long axis or dimension line through the room is not furniture */
      const endSgn = c - a0 < a1 - c ? -1 : 1;
      if (t.ret) { const along = t.ux ? t.ret.cx - t.cx : t.ret.cy - t.cy; if (Math.sign(along) === endSgn) { t.ride = true; if (t.ret.out === undefined) t.ret.out = t.ret.L; break; } continue; }
      const outA = (hi - e1) * mpp, outB = (e0 - lo) * mpp, side = outA >= .4 && outA <= 1.6 ? 1 : outB >= .4 && outB <= 1.6 ? -1 : 0; if (!side) continue;
      const len = side > 0 ? outA : outB, mid = (endSgn < 0 ? a0 : a1) - endSgn * fromEnd / 2 / mpp, out = (side > 0 ? e1 : e0) + side * len / 2 / mpp;
      const r = { kind: 'ret', cx: t.ux ? mid : out, cy: t.ux ? out : mid, L: len, S: fromEnd, ux: t.ux ? 0 : 1, uy: t.ux ? 1 : 0, desk: t, line: true };
      r.out = len; t.ret = r; rets.push(r); t.ride = true; break; } }
  /* a cupboard drawn as a plain box with its doors shown opening: dashed slanted lines fan out from one long side only (the doors' swing).
     With an item tag framed inside the box it is certain; without one it is offered for a look. The doors' side is the front */
  if (lines && lines.curves) for (const r of rets) { if (r.desk) continue;
    /* the swing is drawn in dashes leaning both ways (the two leaves of a V); a hatched wall leans one way only, and a screen on a desk is a few long strokes */
    const band = sg => { let p = 0, m = 0; for (const c of lines.curves) { if (c[3] || c[2] * mpp > .15) continue; const al = r.ux ? c[0] - r.cx : c[1] - r.cy, nd = (r.ux ? c[1] - r.cy : c[0] - r.cx) * sg * mpp - r.S / 2; if (Math.abs(al) * mpp < r.L / 2 + .05 && nd > .02 && nd < .45) { if (c[4] > 0) p++; else m++; } } return Math.min(p, m) >= (p + m) * .25 ? p + m : 0; };
    const n1 = band(1), n2 = band(-1), n = Math.max(n1, n2); if (n < 8 || Math.min(n1, n2) > n / 3) continue;
    /* the item tag: a small framed label inside the box, 25–60 cm long and 10–25 cm high. No tag, no cupboard: in doubt it is left out */
    const tag = rects.some(q => { const ql = Math.max(q.w, q.h) * mpp, qs = Math.min(q.w, q.h) * mpp; return q.cx > r.x0 && q.cx < r.x1 && q.cy > r.y0 && q.cy < r.y1 && ql >= .25 && ql <= .6 && qs >= .1 && qs <= .25 && ql < r.L * .85; });
    if (!tag) continue;
    cabs.push({ ...r, kind: undefined, front: n1 >= n2 ? 1 : -1, door: true, st: 'ok', why: '' }); r.used = true; }
  /* the same, when the return is a box of its own that overlaps the desk by 12 cm or more */
  for (const t of desks) { const r = t.ret; if (!r || t.ride || r.line || r.x0 === undefined) continue;
    const pen = (t.ux ? Math.min(r.y1, t.y1) - Math.max(r.y0, t.y0) : Math.min(r.x1, t.x1) - Math.max(r.x0, t.x0)) * mpp;
    if (pen >= .12) { t.ride = true; r.out = Math.max(.3, r.L - pen); } }
  /* stairs (v1.66.0): nothing of ours stands on a confirmed stair or its landing; what stands on a comb of treads that is not confirmed is marked for a look */
  const stairs = lines ? stairZones(lines, mpp, rects, lines.texts) : [];
  let TT = T, cabs2 = cabs, parts2 = parts;
  if (stairs.length) { const m = .05 / mpp, mark = o => { const z = inStair(stairs, o.cx, o.cy, m); if (!z) return true; if (z.sure) return false;
      o.st = 'check'; o.why = 'עומד על מה שנראה כמו מדרגות (קווים מקבילים במרווח קבוע), בלי חץ או קו שבירה שמאשרים'; return true; };
    TT = T.filter(mark); cabs2 = cabs.filter(mark); parts2 = parts.filter(mark); }
  /* a room's wall or a desk's screen (v1.78.0): a thin line with a door standing in it, or with a full height written beside it, is a room's wall and is not offered as a screen.
     The pieces carrying on along the same line (cut by a mullion or a crossing line, gaps under 30 cm) are the same wall. A door opening against the line: marked for a look.
     A partial height written beside a screen (90–219 cm) is kept with it */
  const doors = lines ? doorArcs(lines, mpp, stairs) : [], fronts = [];
  if (parts2.length) { parts2 = parts2.slice(); partNotes(lines && lines.texts, mpp, parts2, cabs2, TT);
    const lo = p => p.ux ? p.x0 : p.y0, hi = p => p.ux ? p.x1 : p.y1, ax = p => p.ux ? p.cy : p.cx;
    /* a window in a wall (v1.86.0): four and more parallel lines from jamb to jamb across a wall's thickness are glazing, not a desk's screen; three: marked for a look */
    const fb = lines ? TT.concat(rets, cabs2).filter(o => o.x0 !== undefined) : [];
    for (let i = parts2.length - 1; i >= 0; i--) { const p = parts2[i], dr = doorAt(doors, mpp, p), n = p.note; delete p.note;
      const wn = lines ? windowLines(lines, mpp, p, fb) : 0;
      if (wn >= 4 && dr !== 'in' && !(n && n.full)) { fronts.push({ ...p, full: true, by: 'window' }); parts2.splice(i, 1); continue; }
      if (wn === 3 && p.st === 'ok') { p.st = 'check'; p.why = 'שלושה קווים מקבילים באותו אורך ובעובי של קיר: אולי חלון או חזית זכוכית ולא מחיצה של שולחן'; }
      if (dr === 'in' || (n && n.full)) { fronts.push({ ...p, full: true, by: dr === 'in' ? 'door' : 'height' }); parts2.splice(i, 1); continue; }
      if (dr === 'by' && p.st === 'ok') { p.st = 'check'; p.why = 'דלת נפתחת אל הקו הזה: אולי מחיצת חדר עד התקרה ולא מחיצה של שולחן'; }
      if (n && n.h) p.hcm = n.h; }
    for (let grew = fronts.length > 0; grew;) { grew = false;
      for (let i = parts2.length - 1; i >= 0; i--) { const p = parts2[i], f = fronts.find(f => f.ux === p.ux && Math.abs(ax(f) - ax(p)) * mpp < .05 && Math.max(lo(f), lo(p)) - Math.min(hi(f), hi(p)) < .3 / mpp);
        if (f) { fronts.push({ ...p, full: true, by: f.by }); parts2.splice(i, 1); grew = true; } } } }
  return { tables: TT, rets: rets.filter(r => r.desk && TT.includes(r.desk)), cabs: cabs2, parts: parts2, bands, stairs, seats: seats.filter(c => TT.includes(c.t)), doors, fronts, struct, sofas, coffee, wet, tiles };
}
/* ---------- dining, café and high tables (v1.98.0, from the drawing-conventions study of 25 Dec 2026) ---------- */
/* on which of a table's four sides a chair is drawn: curved pieces standing in the strip 5–70 cm outside the side, three and more, reaching 20 cm out or with three true curves
   (the same test seatSides uses for the two long sides; writing is shallow). A side with another box standing in its first 45 cm (a neighbour desk, a return) is not counted:
   the chair there is the neighbour's. Returns { top, bot, lef, rig, n, longs, ends } (longs and ends count the sides along and across the table's own axis) */
export function seatsRound(curves, mpp, b, others = []) {
  if (!curves || !mpp || !b || b.x0 === undefined) return null;
  const d0 = .05 / mpp, d1 = .7 / mpp, blk = .45 / mpp, mx = (b.x1 - b.x0) * .03, my = (b.y1 - b.y0) * .03, out = {};
  const strip = { top: [b.x0 + mx, b.y0 - d1, b.x1 - mx, b.y0 - d0], bot: [b.x0 + mx, b.y1 + d0, b.x1 - mx, b.y1 + d1], lef: [b.x0 - d1, b.y0 + my, b.x0 - d0, b.y1 - my], rig: [b.x1 + d0, b.y0 + my, b.x1 + d1, b.y1 - my] };
  const near = { top: [b.x0 + mx, b.y0 - blk, b.x1 - mx, b.y0], bot: [b.x0 + mx, b.y1, b.x1 - mx, b.y1 + blk], lef: [b.x0 - blk, b.y0 + my, b.x0, b.y1 - my], rig: [b.x1, b.y0 + my, b.x1 + blk, b.y1 - my] };
  const dist = { top: c => b.y0 - c[1], bot: c => c[1] - b.y1, lef: c => b.x0 - c[0], rig: c => c[0] - b.x1 };
  for (const k of ['top', 'bot', 'lef', 'rig']) { const s = strip[k], q = near[k];
    if (others.some(o => o !== b && o.x0 !== undefined && o.x0 < q[2] && o.x1 > q[0] && o.y0 < q[3] && o.y1 > q[1])) { out[k] = false; continue; }
    let n = 0, cu = 0, lo = Infinity, hi = -Infinity;
    for (const c of curves) { if (c[2] * mpp > (c[3] ? .7 : .25) || c[0] < s[0] || c[0] > s[2] || c[1] < s[1] || c[1] > s[3]) continue; n++; if (c[3]) cu++; const d = dist[k](c) * mpp; if (d < lo) lo = d; if (d > hi) hi = d; }
    out[k] = n >= 3 && (hi - lo >= .2 || cu >= 3); }
  const hz = b.ux === 1; out.longs = hz ? out.top + out.bot : out.lef + out.rig; out.ends = hz ? out.lef + out.rig : out.top + out.bot; out.n = out.longs + out.ends;
  return out;
}
/* a table at which people sit all round (v1.98.0): chairs on three of its sides and more, or (a nearly square top, 85–125 cm, up to 1.15 to 1) on two sides and more.
   A work desk has its chair on one long side and guests on the other; nobody sits at its ends. Returns the Hebrew reason, or '' */
export function dineWhy(b, sr) {
  if (!sr || !b) return ''; const L = Math.round(b.L * 100), S = Math.round(b.S * 100), sq = b.L / b.S <= 1.15 && b.L <= 1.25;
  if (b.L > 1.85) return '';
  if (sr.n >= 3) return `כיסאות מצוירים ב-${sr.n} צדדים של השולחן (${L}×${S} ס״מ): שולחן אוכל, שולחן קפיטריה או שולחן ישיבות קטן שיושבים סביבו, ולא שולחן עבודה של אדם אחד`;
  if (sq && sr.n >= 2) return `שולחן כמעט מרובע (${L}×${S} ס״מ) עם כיסאות משני צדדים: שולחן אוכל או שולחן קפה לשניים, ולא שולחן עבודה`;
  return '';
}
/* stools along a table (v1.98.0): plain circles of 28–48 cm (a stool has no back) standing in a row outside a long side, their near edge up to 45 cm from it (or tucked
   under it by up to half), all of one size (within 20%) and at one distance from the edge (within 8 cm), 40 cm and more apart. Two rings on one centre are one stool.
   Returns [n on the side of smaller y or x, n on the other] */
export function stoolRow(rounds, mpp, b) {
  if (!rounds || !mpp || !b || b.x0 === undefined) return [0, 0];
  const hz = b.ux === 1, a0 = hz ? b.x0 : b.y0, a1 = hz ? b.x1 : b.y1, e0 = hz ? b.y0 : b.x0, e1 = hz ? b.y1 : b.x1, at = [[], []];
  for (const [cx, cy, dpx] of rounds) { const d = dpx * mpp; if (d < .28 || d > .48) continue; const al = hz ? cx : cy, ac = hz ? cy : cx;
    if (al < a0 - .05 / mpp || al > a1 + .05 / mpp) continue; const s = ac > e1 ? 1 : ac < e0 ? 0 : -1; if (s < 0) continue;
    const gap = (s ? ac - e1 : e0 - ac) * mpp - d / 2; if (gap < -d * .45 || gap > .45) continue;
    if (at[s].some(o => Math.hypot(o[0] - al, o[1] - ac) * mpp < .1)) continue; at[s].push([al, ac, d]); }
  return at.map(A => { if (A.length < 2) return 0; const med = v => { const q = [...v].sort((x, y) => x - y); return q[Math.floor(q.length / 2)]; }, mc = med(A.map(o => o[1])), md = med(A.map(o => o[2]));
    const row = A.filter(o => Math.abs(o[1] - mc) * mpp <= .08 && Math.abs(o[2] - md) <= md * .2).sort((x, y) => x[0] - y[0]);
    let n = 0, last = -Infinity; for (const o of row) if ((o[0] - last) * mpp >= .4) { n++; last = o[0]; } return n; });
}
/* three stools and more along one side, or two and more along each: a high table, a bar or a dining table, not one person's work desk. Returns the Hebrew reason, or '' */
export function stoolWhy(b, sr) {
  if (!sr || !b) return ''; const n = sr[0] + sr[1]; if (!(Math.max(sr[0], sr[1]) >= 3 || (sr[0] >= 2 && sr[1] >= 2))) return '';
  return `לאורך השולחן (${Math.round(b.L * 100)}×${Math.round(b.S * 100)} ס״מ) מצוירים ${n} עיגולים קטנים בשורה, בלי משענת: שרפרפים. שולחן גבוה, בר או שולחן אוכל, ולא שולחן עבודה של אדם אחד`;
}
/* which long side of a cabinet faces the wall: the one with more ink just outside it. Returns rot in degrees */
export function cabBack(gray, f, mpp, c) {
  const g = gray.data, W = gray.cols, H = gray.rows, off = Math.max(3, .08 / mpp * f), hl = c.L / 2 / mpp * f;
  const side = s => { let n = 0, k = 0; for (let a = -hl; a <= hl; a += 2) { const dd = c.S / 2 / mpp * f + off, x = Math.round(c.cx * f + c.ux * a + (c.ux ? 0 : s * dd)), y = Math.round(c.cy * f + c.uy * a + (c.ux ? s * dd : 0)); k++; if (x >= 0 && y >= 0 && x < W && y < H && g[y * W + x] < 140) n++; } return n / Math.max(1, k); };
  const back = side(-1) >= side(1) ? -1 : 1;                                     /* -1: top / left */
  return c.ux ? (back < 0 ? 0 : 180) : (back < 0 ? 270 : 90);
}

/* the pieces that can be chairs: without those inside a small labelled box. A box 30–100 cm a side with writing in it (real text, or many straight
   strokes and no curve) is a printer, a bin or a cupboard, never a chair */
export function chairPieces(sh, mpp) {
  const boxes = sh.rects.filter(r => { const w = r.w * mpp, h = r.h * mpp; return w >= .3 && h >= .3 && w <= 1 && h <= 1; }).filter(r => {
    const inside = (x, y) => Math.abs(x - r.cx) < r.w / 2 && Math.abs(y - r.cy) < r.h / 2;
    if ((sh.texts || []).some(t => inside(t[0], t[1]))) return true;
    let st = 0, cu = 0; const pts = []; for (const c of sh.curves) if (inside(c[0], c[1])) { if (c[3]) cu++; else { st++; pts.push(c); } }
    if (!(st >= 6 && cu === 0)) return false;
    /* strokes all along one edge, across most of it: the arched back of a chair drawn as a box (v1.80.2), not writing */
    const u = pts.map(c => (c[0] - (r.cx - r.w / 2)) / r.w), v = pts.map(c => (c[1] - (r.cy - r.h / 2)) / r.h), span = a => Math.max(...a) - Math.min(...a);
    const edge = (a, b) => (Math.max(...a) < .32 || Math.min(...a) > .68) && span(b) >= .55;
    return !(edge(v, u) || edge(u, v)); });
  if (!boxes.length) return sh.curves;
  return sh.curves.filter(c => !boxes.some(r => Math.abs(c[0] - r.cx) < r.w / 2 + 1 && Math.abs(c[1] - r.cy) < r.h / 2 + 1));
}
