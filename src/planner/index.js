/* MODULARY space planner – a first test.
   A customer's drawing (picture or PDF) lies on the floor at its real scale. Products are placed on it: each one goes through
   the regular configurator, then stands on the drawing in 2D (a top view rendered from its own 3D model) and in a 3D view of the whole space.
   Everything stays in this browser (IndexedDB) or in a project file the user saves – nothing is uploaded. */
import * as THREE_NS from 'three';
import { bench } from '../families/bench.js';
import { cabinet } from '../families/cabinet.js';
import { desk } from '../families/desk.js';
import { lounge } from '../families/lounge.js';
import { sofa } from '../families/sofa.js';
import { partition } from '../families/partition.js';
import { meeting } from '../families/meeting.js';
import { metalshelf } from '../families/metalshelf.js';
import { taskchair } from '../families/taskchair.js';
import { guestchair } from '../families/guestchair.js';
import { pod } from '../families/pod.js';
import { controlsOf, sanitize, optionList } from '../engine/state.js';
import { seatsRound, dineWhy, stoolRow, stoolWhy } from './detect.js';
import { loadCV, grayOf, matchAll, findCabinets, findColorBars, findWalls, pdfLayers, pdfRects, scaleFromDesks, scaleFromDims, scaleFromBar, writtenScale, drawingColors, findTables, pdfShapes, classifyRects, bubbleWhy, cabBack, seatSides, chairPieces, swingArcs, inStair, isRamp, seatPieces, doorAt, partNotes, softKeep, sofaFront, counterShelf, inkBeside, shelfCounter } from './detect.js';
/* three.js is used through a name of the bundle's own (v1.91.0). The build hides the import line from the code-protection step, which then knows nothing of the import's name
   and may give the same short name to a variable inside a function: every use of three.js in that function then breaks ("is not a constructor"). A plain const is a name it sees */
const THREE = THREE_NS;

const FAMILIES = { bench, cabinet, desk, lounge, sofa, partition, meeting, metalshelf, pod, taskchair, guestchair };
const ROOT = new URL('../', import.meta.url);
const PVER = '1.98.0';
const PRODUCTS = [['office-desk', 'שולחן עבודה'], ['manager-desk', 'שולחן מנהל'], ['bench-desk', 'עמדות עבודה משותפות'], ['meeting-table', 'שולחן ישיבות'], ['round-table', 'שולחן עגול'], ['counter', 'דלפק קבלה'], ['cabinet-low', 'ארון נמוך'], ['cabinet-tall', 'ארון גבוה'], ['drawer-unit', 'יחידת מגירות'], ['kitchenette', 'מטבחון'], ['tuli', 'כיסא טולי'], ['task-chair', 'כיסא עובד'], ['guest-chair', 'כיסא אורח'], ['partition-thin', 'מחיצה דקה'], ['partition-thick', 'מחיצה עבה'], ['partition-frameless', 'מחיצה פריימלס'], ['partition-mobile', 'מחיצה ניידת']];
/* settings that can be changed straight from the list, without opening the configurator */
const QUICK = ['shape', 'n', 'w', 'd', 'h', 'ret'];
const encHash = S => { try { return '#cfg=' + btoa(unescape(encodeURIComponent(JSON.stringify(S)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); } catch (e) { return ''; } };
/* the same small product pictures as the builder's category strip on the site (site-assets branch) */
const THUMBS = 'https://cdn.jsdelivr.net/gh/modulary-office/more-configurator@39b5aa9ca2965f6abbf4ff8e4f818df4911d84a0/modulary/thumbs/';
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const rad = d => d * Math.PI / 180;

/* ---------------- data ---------------- */
async function getJSON(path) { const r = await fetch(new URL(path, ROOT), { cache: 'force-cache' }); if (!r.ok) throw new Error('planner: cannot load ' + path); return r.json(); }
const OAK = 'm5173', BLK = 'm3199';   /* cleft oak ("אלון מבוקע"), black */
const HOUSE = {
  'office-desk': { frame: 'rose', fcolor: '9005', decor: OAK, rtype: 'att', rbody: BLK, rtop: OAK, rfaceOn: false },
  'manager-desk': { frame: 'barcelona', fcolor: '9005', decor: OAK, rtype: 'ride', rbody: BLK, rtop: OAK, rfaceOn: false },
  'bench-desk': { frame: 'rose', fcolor: '9005', decor: OAK },
  'meeting-table': { decor: OAK, ral: '9005', ecol: '9005' },
  'round-table': { decor: OAK, ral: '9005', ecol: '9005', legs: 'pizza' },
  'cabinet-low': { body: BLK, face: BLK, capOn: true, capdec: OAK },
  'drawer-unit': { body: BLK, face: BLK, capOn: true, capdec: OAK },
  counter: { body: BLK, face: OAK },
  _cabinet: { body: BLK, face: BLK }
};
const pcache = {};
function prod(id) {
  return pcache[id] || (pcache[id] = (async () => {
    const product = await getJSON(`products/${id}.json`), cat = {};
    await Promise.all([...new Set(controlsOf(product).filter(c => c.catalog).map(c => c.catalog))].map(async n => { cat[n] = await getJSON(`catalogs/${n}.json`); }));
    /* the house look for everything placed on a drawing (owner's choice): black metal and bodies, cleft-oak tops. Any of it can be changed per item */
    const st = HOUSE[id] || (product.family === 'cabinet' ? HOUSE._cabinet : null); if (st) product.defaults = { ...product.defaults, ...st };
    return { product, cat, family: FAMILIES[product.family] };
  })());
}
const idb = {
  db: null,
  open() { return this.db || (this.db = new Promise((res, rej) => { const r = indexedDB.open('mplan', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); })); },
  async get(k) { try { const d = await this.open(); return await new Promise(res => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(null); }); } catch (e) { return null; } },
  async set(k, v) { try { const d = await this.open(); d.transaction('kv', 'readwrite').objectStore('kv').put(v, k); } catch (e) {} }
};

function boot() {
  const mount = document.getElementById('mplan-mount');
  if (!mount || mount.dataset.on) return; mount.dataset.on = '1';
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = new URL('./planner.min.css', import.meta.url).href; document.head.appendChild(css);

  /* the project: positions are kept in pixels of the drawing, so they stay in place when the scale is set again */
  let D = { v: 1, img: '', iw: 0, ih: 0, mpp: 0, ptpp: 0, seq: 0, items: [] };
  const rt = {};                                  /* runtime per item: { host, inner, P, thumb, m } */
  let img = null, sel = null, mode = '', view = '2d', undo = null;
  let pdfBytes = null, pdfS = 0, ghost = false, ratioAll = [];                  /* the PDF itself, kept for reading its walls */
  const DET = { stage: '', drag: null, rect: null, cand: [], thr: .7, kind: '' };
  const mpp = () => D.mpp || (D.iw ? 12 / D.iw : .01);      /* without a scale the drawing is taken as 12 m wide */

  const el = document.createElement('div'); el.className = 'mpl'; el.dir = 'rtl';
  el.innerHTML = `
  <header class="mpl-bar">
    <b class="mpl-logo">תכנון חלל<i>בטא</i><small class="mpl-ver" title="גרסת הכלי">${PVER}</small></b>
    <button class="mpl-b" data-a="upload">העלאת שרטוט</button>
    <button class="mpl-b" data-a="scale" disabled>קנה מידה</button>
    <button class="mpl-b mpl-pri" data-a="add" disabled>+ הוספת פריט</button>
    <button class="mpl-b" data-a="detect" disabled title="מסמנים רהיט אחד בשרטוט, והכלי מוצא את כל הדומים. גם ארונות, מחיצות וקירות">זיהוי מהשרטוט</button>
    <button class="mpl-b" data-a="look" disabled title="רצפה, קירות וצילום תמונה של החלל">קירות ורצפה</button>
    <button class="mpl-b" data-a="chairs" disabled title="מוסיף כיסא עבודה לכל שולחן שאין לו, והכיסאות שזוהו בשרטוט. בלי זיהוי מחדש">+ הוספת כיסאות</button>
    <button class="mpl-b" data-a="undo" disabled title="ביטול הפעולה האחרונה (Ctrl+Z / ⌘Z)">↶ ביטול</button>
    <span class="mpl-sp"></span>
    <div class="mpl-seg"><button data-v="2d" class="on">שרטוט</button><button data-v="3d">תלת מימד</button></div>
    <a class="mpl-b" href="/" style="text-decoration:none">חזרה לאתר</a>
  </header>
  <div class="mpl-main">
    <div class="mpl-stage">
      <canvas class="mpl-2d"></canvas><div class="mpl-copy">© ${new Date().getFullYear()} MODULARY · modulary.co.il — כל הזכויות שמורות. הכלי והתכנים מוגנים בזכויות יוצרים.</div><div class="mpl-3d" hidden></div>
      <div class="mpl-empty"><b>מתחילים משרטוט</b><ol class="mpl-steps"><li>מעלים תמונה או PDF של תוכנית הקומה</li><li>מסמנים מידה אחת ידועה, כדי שהכול יהיה בקנה מידה אמיתי</li><li>לוחצים על מקום בשרטוט, בוחרים רהיט ומעצבים אותו</li><li>צופים בחלל בתלת מימד</li></ol><span>השרטוט נשאר בדפדפן שלכם בלבד ולא נשלח לשום מקום.</span><button class="mpl-b mpl-pri" data-a="upload">בחירת קובץ</button></div>
      <button type="button" class="mpl-sidetog" data-a="side" aria-label="הסתרת רשימת הפריטים" title="הסתרה או הצגה של רשימת הפריטים">‹</button><div class="mpl-zoom" hidden><button type="button" data-z="in" aria-label="הגדלה">+</button><button type="button" data-z="out" aria-label="הקטנה">−</button><button type="button" data-z="fit" aria-label="כל השרטוט">⤢</button></div><div class="mpl-hint"></div><div class="mpl-pop" hidden></div><div class="mpl-det" hidden></div>
    </div>
    <aside class="mpl-side"><h3>פריטים בחלל</h3><div class="mpl-warn"></div><div class="mpl-list"></div>
      <div class="mpl-foot"><button class="mpl-b" data-a="copy">העתקת רשימה</button><button class="mpl-b" data-a="save" title="מוריד קובץ אחד עם השרטוט וכל הפריטים, כדי לפתוח את התכנון במחשב אחר או לשמור אותו בתיק הלקוח">שמירה כקובץ</button><button class="mpl-b" data-a="open" title="פותח תכנון שנשמר כקובץ">פתיחת קובץ</button><button class="mpl-b" data-a="new">תכנון חדש</button></div></aside>
  </div>
  <div class="mpl-cfg" hidden><div class="mpl-cfgbar"><b></b><span class="mpl-sp"></span><button class="mpl-b" data-a="cfg-cancel">→ חזרה לשרטוט</button><button class="mpl-b mpl-pri" data-a="cfg-ok">הצב בשרטוט</button></div><div class="mpl-legs" hidden></div><div class="mpl-cfgbody"></div></div>
  <div class="mpl-toast" hidden></div>
  <input type="file" hidden data-f="plan" accept="image/*,application/pdf,.pdf"><input type="file" hidden data-f="proj" accept=".json,application/json">`;
  document.body.appendChild(el);
  /* the planner fills the window: the site page behind it must not scroll, or it carries the planner with it (the configurator scrolls its panels into view) */
  document.documentElement.style.overflow = 'hidden'; document.body.style.overflow = 'hidden';
  function unscroll() { try { if (scrollX || scrollY) scrollTo(0, 0); } catch (e) {} [el, el.querySelector('.mpl-main'), el.querySelector('.mpl-stage'), el.querySelector('.mpl-3d')].forEach(n => { if (n) { n.scrollTop = 0; n.scrollLeft = 0; } }); }
  addEventListener('scroll', () => { if ($('.mpl-cfg').hidden) unscroll(); }, { passive: true });
  const $ = s => el.querySelector(s), $$ = s => [...el.querySelectorAll(s)];
  const cv = $('.mpl-2d'), cx = cv.getContext('2d'), stage = $('.mpl-stage'), pop = $('.mpl-pop'), hint = $('.mpl-hint');

  let toastT; function toast(t, act, fn) { const b = $('.mpl-toast'); b.innerHTML = esc(t) + (act ? `<button type="button">${esc(act)}</button>` : ''); b.hidden = false; if (act) b.querySelector('button').onclick = () => { b.hidden = true; fn(); }; clearTimeout(toastT); toastT = setTimeout(() => { b.hidden = true; }, act ? 7000 : 2600); }
  /* undo (v1.80.4): a snapshot of the items after every settled change (half a second without another), back to 40 steps. A new plan starts a new history */
  let hist = [], hsnap = null, snapD = null;
  const histSync = () => { const cur = JSON.stringify(D.items); if (snapD !== D) { hist = []; snapD = D; } else if (hsnap !== null && cur !== hsnap) { hist.push(hsnap); if (hist.length > 40) hist.shift(); } hsnap = cur; const ub = $('[data-a="undo"]'); if (ub) ub.disabled = !hist.length; };
  let saveT; function dirty() { clearTimeout(saveT); saveT = setTimeout(() => { saveT = 0; histSync(); idb.set('current', D); }, 500); }
  async function undoLast() {
    if (saveT) { clearTimeout(saveT); saveT = 0; histSync(); }
    if (!hist.length) { toast('אין פעולה לבטל'); return; }
    const prev = hist.pop(); D.items = JSON.parse(prev); hsnap = prev; snapD = D; $('[data-a="undo"]').disabled = !hist.length;
    sel = null; Object.keys(rt).forEach(dispose); list(); draw(); idb.set('current', D); toast('הפעולה האחרונה בוטלה');
    const mine = D, its = D.items.slice(); for (const it of its) { if (D !== mine || !D.items.includes(it)) break; if (!pdata[it.product]) pdata[it.product] = await prod(it.product); await build(it); }
  }

  /* ---------------- 3D scene (also renders the top views used in 2D) ---------------- */
  /* without WebGL the drawing side still works (upload, scale, add, detect, list); only 3D and top-view pictures are off */
  let NO3D = false, renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); if (!renderer.getContext()) throw new Error('no gl'); }
  catch (e) { console.warn('WebGL unavailable', e); NO3D = true;
    const stub = () => new Proxy(function () {}, { get: (t, k) => k === 'domElement' ? (t._c || (t._c = document.createElement('canvas'))) : k === 'getMaxAnisotropy' ? () => 1 : k === Symbol.toPrimitive ? () => 0 : stub(), apply: () => stub(), construct: () => stub() });
    renderer = stub(); }
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('.mpl-3d').appendChild(renderer.domElement);
  renderer.domElement.addEventListener('webglcontextlost', e => e.preventDefault());
  renderer.domElement.addEventListener('webglcontextrestored', () => { D.items.forEach(build); });
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const scene = new THREE.Scene(), BG = new THREE.Color(0xebe6dc);
  const camera = new THREE.PerspectiveCamera(32, 1, .1, 400);
  if (!NO3D) { const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene();
    const room = new THREE.Mesh(new THREE.BoxGeometry(14, 8, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(.3, .29, .27), side: THREE.BackSide })); room.position.y = 3.4; es.add(room);
    const panel = (w, h, p, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i * .98, i * .95), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 1, 0); es.add(m); };
    panel(8, 6, [0, 7.2, .5], 3.6); panel(4.5, 4, [6.4, 3.4, 2.6], 4); panel(4, 3.2, [-6.6, 2.6, 1.2], 1.4); panel(6, 1.6, [-1.5, 4.6, -6.6], 2.4);
    scene.environment = pm.fromScene(es, .04).texture; }
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc4b3, .45));
  const key = new THREE.DirectionalLight(0xfff3e2, 1.6); key.castShadow = true; key.shadow.mapSize.set(4096, 4096); key.shadow.bias = -.0004; key.shadow.normalBias = .02; scene.add(key, key.target);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ color: BG })); ground.rotation.x = -Math.PI / 2; ground.position.y = -.03; scene.add(ground);
  const planMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const plan = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), planMat); plan.rotation.x = -Math.PI / 2; plan.position.y = -.01; plan.visible = false; scene.add(plan);
  const shadowFloor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: .22, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); shadowFloor.rotation.x = -Math.PI / 2; shadowFloor.position.y = .0005; shadowFloor.receiveShadow = true; scene.add(shadowFloor);
  const cam = { th: .7, ph: .95, r: 14, tx: 0, tz: 0 };
  /* yellow frame on the floor around the selected item */
  const selFrame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1)), new THREE.LineBasicMaterial({ color: 0xf5c518, toneMapped: false, depthTest: false }));
  selFrame.rotation.x = -Math.PI / 2; selFrame.renderOrder = 5; selFrame.visible = false; const selG = new THREE.Group(); selG.add(selFrame); scene.add(selG);
  /* rotate handle, as in the drawing: a yellow knob on a stem in front of the item */
  const knobMat = new THREE.MeshBasicMaterial({ color: 0xf5c518, toneMapped: false, depthTest: false });
  const knob = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), knobMat); knob.renderOrder = 6;
  const knobRing = new THREE.Mesh(new THREE.TorusGeometry(1, .16, 8, 28), new THREE.MeshBasicMaterial({ color: 0x16130f, toneMapped: false, depthTest: false })); knobRing.rotation.x = -Math.PI / 2; knobRing.renderOrder = 7;
  const stem = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), new THREE.LineBasicMaterial({ color: 0x16130f, toneMapped: false, depthTest: false })); stem.renderOrder = 6;
  const knobG = new THREE.Group(); knobG.add(knob, knobRing, stem); knobG.visible = false; selG.add(knobG);
  function mark() { const it = sel; if (!it || !rt[it.id]) { selFrame.visible = false; return; } const h = rt[it.id].host; selG.position.set(h.position.x, .012, h.position.z); selG.rotation.y = h.rotation.y; selFrame.scale.set((it.w || 1) + .12, (it.d || 1) + .12, 1); selFrame.visible = true;
    const kr = Math.max(.07, Math.min(.2, cam.r * .012)), gap = Math.max(.25, cam.r * .04), z0 = -((it.d || 1) / 2 + .06);
    knob.scale.setScalar(kr); knobRing.scale.setScalar(kr); knob.position.set(0, .02, z0 - gap); knobRing.position.copy(knob.position);
    stem.position.set(0, .02, z0); stem.scale.set(1, 1, gap - kr); knobG.visible = view === '3d'; }

  function planTo3D() {
    if (!img) { plan.visible = false; return; }
    const w = D.iw * mpp(), h = D.ih * mpp(), span = Math.max(w, h);
    if (planMat.map) planMat.map.dispose(); const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; t.needsUpdate = true; planMat.map = t; planMat.needsUpdate = true;
    plan.scale.set(w, h, 1); plan.visible = true; shadowFloor.scale.set(w + 6, h + 6, 1);
    key.position.set(span * .35, span * .9 + 4, span * .3); key.target.position.set(0, 0, 0);
    const sc = key.shadow.camera, e = span * .62 + 2; sc.left = -e; sc.right = e; sc.top = e; sc.bottom = -e; sc.near = .5; sc.far = span * 2.4 + 12; sc.updateProjectionMatrix();
    cam.r = span * 1.5 + 3; cam.tx = 0; cam.tz = 0;
    buildArch();
  }
  const place = it => { const r = rt[it.id]; if (!r) return; r.host.position.set((it.px - D.iw / 2) * mpp(), 0, (it.py - D.ih / 2) * mpp()); r.host.rotation.y = -rad(it.rot); if (it === sel) mark(); };

  function dispose(id) { const r = rt[id]; if (!r) return; scene.remove(r.host); r.host.traverse(o => { if (o.geometry) o.geometry.dispose(); }); delete rt[id]; }
  async function build(it) {
    try {
      const { product, cat, family } = await prod(it.product); pdata[it.product] = { product, cat, family };
      dispose(it.id);
      if (!D.items.includes(it)) return;   /* removed while its model was loading: nothing to show */
      const host = new THREE.Group(), inner = new THREE.Group(); host.add(inner);
      const S = JSON.parse(JSON.stringify(it.state));
      const P = family.create({ THREE, scene: inner, renderer, maxAniso, ao: new THREE.Mesh(), S, product, cat, tweenColor: (m, hex) => m.color.set(hex), showDims: () => false });
      P.build(); for (let i = 0; i < 30; i++) P.tick && P.tick(.1, x => x);
      if (P.dimsGroup) P.dimsGroup.visible = false;
      inner.traverse(o => { if (o.userData && o.userData.aux && !/^(desk|meeting)$/.test(product.family)) o.visible = false; });
      /* footprint: the visible furniture itself, without the chairs that only show scale */
      inner.updateMatrixWorld(true); const box = new THREE.Box3();
      (function walk(o) { if (!o.visible || (o.userData && o.userData.aux)) return; if (o.isMesh && o.geometry) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } o.children.forEach(walk); })(inner);
      if (box.isEmpty()) box.set(new THREE.Vector3(-.5, 0, -.5), new THREE.Vector3(.5, 1, .5));
      inner.position.set(-(box.min.x + box.max.x) / 2, 0, -(box.min.z + box.max.z) / 2);
      /* the item's point on the drawing is the middle of its whole footprint, while the product is built round its main top:
         with a return the two differ. Keep the main top where it stands: an item read from the drawing lands on its drawn rectangle,
         and adding, removing or resizing a return no longer slides the desk */
      { /* a desk with a return: the main top is the first S.d of the depth, the return carries on from it toward the sitter (the family centres the whole shape) */
        const hasR = product.family === 'desk' && (S.layout || 'single') === 'single' && (S.ret === 'right' || S.ret === 'left');
        const ox = 0, oz = hasR ? Math.max(0, ((box.max.z - box.min.z) - (Number(S.d) || 70) / 100) / 2) : 0;
        if (it.ox !== undefined && D.mpp) { const dx = ox - it.ox, dz = oz - it.oz, a = rad(it.rot || 0); if (Math.abs(dx) + Math.abs(dz) > .002) { it.px += (dx * Math.cos(a) - dz * Math.sin(a)) / mpp(); it.py += (dx * Math.sin(a) + dz * Math.cos(a)) / mpp(); dirty(); } }
        it.ox = +ox.toFixed(4); it.oz = +oz.toFixed(4); }
      it.w = +(box.max.x - box.min.x).toFixed(3); it.d = +(box.max.z - box.min.z).toFixed(3);
      rt[it.id] = { host, inner, P, thumb: null, m: .75 }; scene.add(host); place(it);
      shoot(it); [1200, 3500].forEach(ms => setTimeout(() => { if (rt[it.id] && rt[it.id].host === host) { shoot(it); draw(); } }, ms));   /* decor pictures arrive a little later */
      draw(); list();
    } catch (e) { console.error(e); toast('לא הצלחתי לבנות את הפריט'); }
  }
  /* top view of one item, straight down, on a transparent ground */
  function shoot(it) {
    const r = rt[it.id]; if (!r) return;
    const W = it.w + 2 * r.m, Dp = it.d + 2 * r.m, ppm = Math.min(240, 1600 / Math.max(W, Dp));
    const vis = D.items.map(o => rt[o.id] && [rt[o.id].host, rt[o.id].host.visible]).filter(Boolean);
    vis.forEach(([h]) => { h.visible = h === r.host; });
    const keep = [plan.visible, ground.visible, shadowFloor.visible, r.host.position.clone(), r.host.rotation.y, renderer.getPixelRatio()];
    const sfv = selFrame.visible, kgv = knobG.visible; selFrame.visible = knobG.visible = false; plan.visible = ground.visible = shadowFloor.visible = false; r.host.position.set(0, 0, 0); r.host.rotation.y = 0; scene.background = null;
    const oc = new THREE.OrthographicCamera(-W / 2, W / 2, Dp / 2, -Dp / 2, .1, 30); oc.position.set(0, 12, 0); oc.up.set(0, 0, -1); oc.lookAt(0, 0, 0);
    const sm = renderer.shadowMap.enabled; renderer.shadowMap.enabled = false;
    renderer.setPixelRatio(1); renderer.setSize(Math.round(W * ppm), Math.round(Dp * ppm), false); renderer.setClearColor(0x000000, 0); renderer.render(scene, oc);
    const c = document.createElement('canvas'); c.width = renderer.domElement.width; c.height = renderer.domElement.height; c.getContext('2d').drawImage(renderer.domElement, 0, 0); r.thumb = NO3D ? null : c;
    renderer.shadowMap.enabled = sm; [plan.visible, ground.visible, shadowFloor.visible] = keep; r.host.position.copy(keep[3]); r.host.rotation.y = keep[4]; renderer.setPixelRatio(keep[5]);
    vis.forEach(([h, v]) => { h.visible = v; }); selFrame.visible = sfv; knobG.visible = kgv; size3();
  }
  function size3() { const w = stage.clientWidth || 800, h = stage.clientHeight || 600; renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  let raf = 0;
  function loop() {
    raf = 0; if (view !== '3d') return;
    const sp = Math.sin(cam.ph), ty = .5;
    camera.position.set(cam.tx + cam.r * sp * Math.sin(cam.th), ty + cam.r * Math.cos(cam.ph), cam.tz + cam.r * sp * Math.cos(cam.th)); camera.lookAt(cam.tx, ty, cam.tz); const nr = Math.max(.03, Math.min(1, cam.r * .02)); if (Math.abs(camera.near - nr) > nr * .1) { camera.near = nr; camera.far = Math.max(60, cam.r * 25); camera.updateProjectionMatrix(); }
    if (sel && knobG.visible) mark(); scene.background = BG; renderer.render(scene, camera); raf = requestAnimationFrame(loop);
  }
  { const c3 = renderer.domElement; let p0 = null;
    /* in 3D an item can be picked and dragged across the floor; anywhere else the drag turns the view */
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), floorP = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitP = new THREE.Vector3();
    const aim = e => { const b = c3.getBoundingClientRect(); ndc.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1); ray.setFromCamera(ndc, camera); };
    const onFloor = e => { aim(e); return ray.ray.intersectPlane(floorP, hitP) ? hitP.clone() : null; };
    function pick3(e) {
      aim(e); const hosts = D.items.map(it => rt[it.id] && rt[it.id].host).filter(Boolean);
      const h = ray.intersectObjects(hosts, true).find(x => { let o = x.object; while (o && !(o.userData && o.userData.aux)) o = o.parent; if (o) return false; for (let q = x.object; q; q = q.parent) if (!q.visible) return false; return true; });
      if (!h) return null; let o = h.object; while (o && !hosts.includes(o)) o = o.parent; return D.items.find(it => rt[it.id] && rt[it.id].host === o) || null;
    }
    /* two fingers in 3D: pinch to zoom, move both to shift the view */
    const T3 = new Map(); let pin3 = null;
    const two3 = () => { const [a, b] = [...T3.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; };
    c3.addEventListener('pointerdown', e => {
      c3.setPointerCapture(e.pointerId); T3.set(e.pointerId, [e.clientX, e.clientY]);
      if (T3.size === 2) { if (p0 && p0.moved) dirty(); p0 = null; const t = two3(); pin3 = { d0: t.d, r0: cam.r, m: t.m }; return; }
      if (T3.size > 2) return;
      if (sel && knobG.visible && e.button === 0) { aim(e); if (ray.intersectObject(knob, false).length || ray.intersectObject(knobRing, false).length) { p0 = { x: e.clientX, y: e.clientY, rot: sel }; c3.style.cursor = 'grabbing'; return; } }
      const pan = e.button === 2 || e.shiftKey, it = !pan && e.button === 0 ? pick3(e) : null;
      if (it) { select(it, true); const f = onFloor(e), x0 = (it.px - D.iw / 2) * mpp(), z0 = (it.py - D.ih / 2) * mpp(); p0 = { x: e.clientX, y: e.clientY, it, dx: f ? x0 - f.x : 0, dz: f ? z0 - f.z : 0 }; c3.style.cursor = 'grabbing'; return; }
      if (!pan && sel) select(null);                        /* a press on empty space lets go of the selected item, so the view can move freely */
      p0 = { x: e.clientX, y: e.clientY, pan, sx: e.clientX, sy: e.clientY };
    });
    c3.addEventListener('pointermove', e => {
      if (T3.has(e.pointerId)) T3.set(e.pointerId, [e.clientX, e.clientY]);
      if (pin3 && T3.size >= 2) { const t = two3(), dx = t.m[0] - pin3.m[0], dy = t.m[1] - pin3.m[1], k = cam.r * .0014; pin3.m = t.m;
        cam.r = Math.max(1.5, Math.min(250, pin3.r0 * pin3.d0 / t.d)); cam.tx -= (dx * Math.cos(cam.th) + dy * Math.sin(cam.th)) * k; cam.tz -= (-dx * Math.sin(cam.th) + dy * Math.cos(cam.th)) * k; return; }
      if (!p0) { let on = false; if (sel && knobG.visible) { aim(e); on = ray.intersectObject(knob, false).length > 0; } c3.style.cursor = on ? 'alias' : pick3(e) ? 'grab' : ''; return; }
      if (p0.rot) { const f = onFloor(e), h = rt[p0.rot.id] && rt[p0.rot.id].host; if (f && h) { let a = Math.atan2(f.x - h.position.x, -(f.z - h.position.z)) * 180 / Math.PI; if (!e.shiftKey) a = Math.round(a / 15) * 15; p0.rot.rot = (a + 360) % 360; place(p0.rot); p0.moved = true; } return; }
      if (p0.it) { const f = onFloor(e); if (f) { p0.it.px = (f.x + p0.dx) / mpp() + D.iw / 2; p0.it.py = (f.z + p0.dz) / mpp() + D.ih / 2; place(p0.it); mark(); p0.moved = true; } return; }
      const dx = e.clientX - p0.x, dy = e.clientY - p0.y; p0.x = e.clientX; p0.y = e.clientY;
      if (p0.pan) { const k = cam.r * .0014; cam.tx -= (dx * Math.cos(cam.th) + dy * Math.sin(cam.th)) * k; cam.tz -= (-dx * Math.sin(cam.th) + dy * Math.cos(cam.th)) * k; }
      else { cam.th -= dx * .006; cam.ph = Math.max(.12, Math.min(1.5, cam.ph - dy * .005)); } });
    ['pointerup', 'pointercancel'].forEach(t => c3.addEventListener(t, e => { T3.delete(e.pointerId); if (pin3) { if (T3.size < 2) pin3 = null; p0 = null; return; } if (p0 && (p0.it || p0.rot)) { if (p0.moved) { dirty(); draw(); } c3.style.cursor = ''; } else if (p0 && !p0.pan && Math.hypot(e.clientX - p0.sx, e.clientY - p0.sy) < 4 && sel) { select(null); } p0 = null; }));
    c3.addEventListener('wheel', e => { e.preventDefault(); cam.r = Math.max(1.5, Math.min(250, cam.r * Math.exp(e.deltaY * .0012))); }, { passive: false });
    c3.addEventListener('contextmenu', e => e.preventDefault()); }

  /* ---------------- 2D view ---------------- */
  const V = { z: 1, ox: 0, oy: 0 };               /* screen = image px × z + offset (CSS px) */
  let sc2 = [];                                    /* points of the scale line being measured */
  const toImg = (x, y) => [(x - V.ox) / V.z, (y - V.oy) / V.z];
  function fit() { const w = stage.clientWidth, h = stage.clientHeight; if (!D.iw) return; V.z = Math.min((w - 60) / D.iw, (h - 60) / D.ih); V.ox = (w - D.iw * V.z) / 2; V.oy = (h - D.ih * V.z) / 2; }
  let drawQ = 0; function drawSoon() { if (!drawQ) drawQ = requestAnimationFrame(() => { drawQ = 0; draw(); }); }
  function draw() {
    const w = stage.clientWidth, h = stage.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, w, h);
    if (!img) return;
    cx.fillStyle = '#fff'; cx.fillRect(V.ox, V.oy, D.iw * V.z, D.ih * V.z); cx.imageSmoothingQuality = 'high'; cx.drawImage(img, V.ox, V.oy, D.iw * V.z, D.ih * V.z);
    const k = V.z / mpp();                         /* CSS px per metre */
    D.items.forEach(it => {
      const r = rt[it.id]; cx.save(); cx.translate(V.ox + it.px * V.z, V.oy + it.py * V.z); cx.rotate(rad(it.rot));
      const w2 = (it.w || 1.4) * k, d2 = (it.d || .7) * k;
      if (r && r.thumb) { const m = r.m * k; cx.drawImage(r.thumb, -w2 / 2 - m, -d2 / 2 - m, w2 + 2 * m, d2 + 2 * m); }
      else { cx.fillStyle = 'rgba(22,19,15,.18)'; cx.fillRect(-w2 / 2, -d2 / 2, w2, d2); }
      if (it === sel) { cx.lineWidth = 2; cx.strokeStyle = '#f5c518'; cx.strokeRect(-w2 / 2 - 3, -d2 / 2 - 3, w2 + 6, d2 + 6); cx.lineWidth = 1; cx.strokeStyle = '#16130f'; cx.strokeRect(-w2 / 2 - 4.5, -d2 / 2 - 4.5, w2 + 9, d2 + 9);
        cx.beginPath(); cx.moveTo(0, -d2 / 2 - 5); cx.lineTo(0, -d2 / 2 - 26); cx.stroke(); cx.beginPath(); cx.arc(0, -d2 / 2 - 32, 7, 0, 7); cx.fillStyle = '#f5c518'; cx.fill(); cx.stroke(); }
      cx.rotate(-rad(it.rot)); cx.beginPath(); cx.arc(0, 0, 10, 0, 7); cx.fillStyle = '#16130f'; cx.fill(); cx.fillStyle = '#fff'; cx.font = '600 11px sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(it.n, 0, .5);
      cx.restore();
    });
    detDraw();
    if (ghost && D.mpp) { const k = V.z / mpp(), cxp = V.ox + (D.iw / 2) * V.z, cyp = V.oy + (D.ih / 2) * V.z, w = 1.6 * k, d = .8 * k;
      cx.save(); cx.fillStyle = 'rgba(245,197,24,.45)'; cx.strokeStyle = '#8a6d00'; cx.lineWidth = 2; cx.fillRect(cxp - w / 2, cyp - d / 2, w, d); cx.strokeRect(cxp - w / 2, cyp - d / 2, w, d);
      cx.beginPath(); cx.arc(cxp, cyp + d / 2 + .35 * k, .27 * k, 0, 7); cx.fill(); cx.stroke(); cx.fillStyle = '#16130f'; cx.font = '600 12px system-ui'; cx.textAlign = 'center'; cx.fillText('שולחן 160×80 לדוגמה', cxp, cyp - d / 2 - 8); cx.restore(); }
    if (sc2.length) { cx.strokeStyle = '#d4380d'; cx.fillStyle = '#d4380d'; cx.lineWidth = 2; cx.beginPath(); sc2.forEach(([x, y], i) => { const X = V.ox + x * V.z, Y = V.oy + y * V.z; i ? cx.lineTo(X, Y) : cx.moveTo(X, Y); }); cx.stroke(); sc2.forEach(([x, y]) => { cx.beginPath(); cx.arc(V.ox + x * V.z, V.oy + y * V.z, 4, 0, 7); cx.fill(); }); }
  }
  function hit(x, y, touch) {
    const k = V.z / mpp(), pad = touch ? 0 : 2;
    for (let i = D.items.length - 1; i >= 0; i--) { const it = D.items[i], dx = x - (V.ox + it.px * V.z), dy = y - (V.oy + it.py * V.z), c = Math.cos(-rad(it.rot)), s = Math.sin(-rad(it.rot)), lx = dx * c - dy * s, ly = dx * s + dy * c, w2 = (it.w || 1.4) * k / 2, d2 = (it.d || .7) * k / 2;
      if (it === sel && Math.hypot(lx, ly + d2 + 32) < 12) return { it, rot: true };
      if (Math.abs(lx) <= w2 + pad && Math.abs(ly) <= d2 + pad) return { it }; }
    return null;
  }
  { let g = null;
    /* touch: one finger pans or drags an item, two fingers pinch to zoom (and pan with the pinch).
       In the measuring and placing modes a tap acts only when the finger lifts without moving, so a pinch never drops a point. */
    const P = new Map(); let pinch = null, pinched = false;
    const loc = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    const two = () => { const [a, b] = [...P.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; };
    cv.addEventListener('pointerdown', e => {
      if (!img) return; const [x, y] = loc(e); closePop();
      try { cv.setPointerCapture(e.pointerId); } catch (er) {}
      P.set(e.pointerId, [x, y]);
      if (P.size === 2) { if (g && g.moved && g.it) { place(g.it); dirty(); } g = null; pinched = true; const t = two(); pinch = { d0: t.d, z0: V.z, im: toImg(...t.m) }; return; }
      if (P.size > 2) return;
      pinched = false;
      if (mode === 'dsel') { const p = toImg(x, y); g = { t: 'rect', x0: p[0], y0: p[1] }; DET.drag = [p[0], p[1], p[0], p[1]]; return; }
      if (mode === 'scale' || mode === 'add' || DET.stage === 'review') { g = { t: 'pan', x, y, sx: x, sy: y, tap: true }; return; }
      const h = hit(x, y, e.pointerType === 'touch');
      if (h) { select(h.it, true); g = h.rot ? { t: 'rot', it: h.it } : { t: 'move', it: h.it, dx: h.it.px - toImg(x, y)[0], dy: h.it.py - toImg(x, y)[1] }; }
      else { select(null); g = { t: 'pan', x, y, sx: x, sy: y }; }
    });
    cv.addEventListener('pointermove', e => {
      if (!P.has(e.pointerId)) return; const [x, y] = loc(e); P.set(e.pointerId, [x, y]);
      if (pinch && P.size >= 2) { const t = two(); V.z = Math.max(.02, Math.min(40, pinch.z0 * t.d / pinch.d0)); V.ox = t.m[0] - pinch.im[0] * V.z; V.oy = t.m[1] - pinch.im[1] * V.z; drawSoon(); return; }
      if (!g) return;
      if (g.t === 'rect') { const p = toImg(x, y); DET.drag[2] = p[0]; DET.drag[3] = p[1]; }
      else if (g.t === 'pan') { V.ox += x - g.x; V.oy += y - g.y; g.x = x; g.y = y; if (Math.hypot(x - g.sx, y - g.sy) > 8) g.moved = true; }
      else if (g.t === 'move') { const [px, py] = toImg(x, y); g.it.px = px + g.dx; g.it.py = py + g.dy; g.moved = true; }
      else { let a = Math.atan2(x - (V.ox + g.it.px * V.z), -(y - (V.oy + g.it.py * V.z))) * 180 / Math.PI; if (!e.shiftKey) a = Math.round(a / 15) * 15; g.it.rot = (a + 360) % 360; g.moved = true; }
      drawSoon();
    });
    ['pointerup', 'pointercancel'].forEach(t => cv.addEventListener(t, e => {
      P.delete(e.pointerId);
      if (pinch) { if (P.size < 2) pinch = null; if (!P.size) pinched = false; g = null; return; }
      if (g && g.tap && !g.moved && !pinched && t === 'pointerup') {
        const x = g.sx, y = g.sy; g = null;
        if (mode === 'scale') { sc2.push(toImg(x, y)); if (sc2.length === 2) askScale(x, y); else hint.textContent = 'עכשיו לחץ על הנקודה השנייה של המידה'; draw(); }
        else if (mode === 'add') { const [px, py] = toImg(x, y); pick(x, y, px, py); }
        else if (DET.stage === 'review') detTap(...toImg(x, y));
        return;
      }
      if (g && g.t === 'rect') { g = null; detRect(); return; }
      if (g && g.moved && g.it) { place(g.it); dirty(); } g = null;
    }));
    /* Safari's own page zoom would fight the pinch */
    ['gesturestart', 'gesturechange'].forEach(t => stage.addEventListener(t, e => e.preventDefault()));
    cv.addEventListener('wheel', e => { if (!img) return; e.preventDefault(); const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, [ix, iy] = toImg(x, y); V.z = Math.max(.02, Math.min(40, V.z * Math.exp(-e.deltaY * .0015))); V.ox = x - ix * V.z; V.oy = y - iy * V.z; closePop(); drawSoon(); }, { passive: false });
  }
  addEventListener('keydown', e => {
    if (!$('.mpl-cfg').hidden || /INPUT|TEXTAREA|SELECT/.test((e.target.tagName || ''))) return;
    if (e.key === 'Escape') { setMode(''); closePop(); detEnd(); return; }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'z' || e.key === 'Z' || e.key === 'ז' || e.code === 'KeyZ')) { e.preventDefault(); undoLast(); return; }
    if (!sel) return; const st = (e.shiftKey ? .01 : .05) / mpp();
    if (e.key === 'Delete' || e.key === 'Backspace') { remove(sel); e.preventDefault(); }
    else if (e.key === 'r' || e.key === 'R' || e.key === 'ר') { sel.rot = (sel.rot + 90) % 360; }
    else if (e.key === 'ArrowLeft') sel.px -= st; else if (e.key === 'ArrowRight') sel.px += st; else if (e.key === 'ArrowUp') sel.py -= st; else if (e.key === 'ArrowDown') sel.py += st;
    else if ((e.ctrlKey || e.metaKey) && (e.key === 'd' || e.key === 'ג')) { e.preventDefault(); dup(sel); return; } else return;
    if (/^Arrow/.test(e.key)) e.preventDefault(); if (sel) place(sel); mark(); dirty(); draw();
  });

  /* ---------------- small dialogs ---------------- */
  function openPop(x, y, html) { pop.innerHTML = html; pop.hidden = false; const w = stage.clientWidth, h = stage.clientHeight; pop.style.left = Math.max(8, Math.min(w - pop.offsetWidth - 8, x - pop.offsetWidth / 2)) + 'px'; pop.style.top = Math.max(8, Math.min(h - pop.offsetHeight - 8, y + 14)) + 'px'; }
  document.addEventListener('pointerdown', e => {   /* a press anywhere else closes an open panel */
    if (!pop.hidden && !pop.contains(e.target) && !e.target.closest('[data-a="look"],[data-a="detect"]')) closePop();
    /* the detection bar: presses on the drawing belong to it (marking, ticking), any other press outside it ends it */
    const db = $('.mpl-det'); if (db && !db.hidden && !cvBusy && !db.contains(e.target) && !e.target.closest('.mpl-2d,.mpl-3d,.mpl-pop,.mpl-cfg,.mpl-zoom')) detEnd();
  }, true);
  function closePop() { pop.hidden = true; pop.innerHTML = ''; pop.onclick = null; if (ghost) { ghost = false; draw(); } }   /* closing the check step keeps the scale chosen so far */
  function setMode(m) { mode = m; sc2 = []; cv.classList.toggle('add', m === 'add'); cv.classList.toggle('scale', m === 'scale'); cv.classList.toggle('dsel', m === 'dsel'); $('[data-a="add"]').classList.toggle('on', m === 'add'); $('[data-a="scale"]').classList.toggle('on', m === 'scale');
    hint.textContent = m === 'add' ? 'לחץ על השרטוט במקום שבו יעמוד הפריט' : m === 'scale' ? 'לחץ על שתי נקודות בשרטוט שהמרחק ביניהן ידוע (למשל קצוות של קיר)' : ''; draw(); }
  function askScale(x, y) {
    hint.textContent = '';
    openPop(x, y, `<h4>מה המרחק האמיתי בין שתי הנקודות?</h4><div class="row"><input data-i="cm" inputmode="decimal" placeholder="350"><span>ס״מ</span><button class="mpl-b mpl-pri" data-a="scale-ok">אישור</button></div>${D.ptpp ? '<small>או לפי קנה המידה של הדף:</small><div class="row"><span>1:</span><input data-i="ratio" inputmode="numeric" placeholder="50"><button class="mpl-b" data-a="ratio-ok">אישור</button></div>' : ''}`);
    pop.querySelector('input').focus();
  }
  function scaleSet(v, msg, keep) { if (!(v > 0)) { toast('צריך מספר גדול מאפס'); return; } D.mpp = v; if (!keep) closePop(); setMode('');   /* keep: the check step before detection stays open while its scale chips are tried (v1.92.1) */ D.items.forEach(place); planTo3D(); warn(); dirty(); draw(); if (msg !== false) toast(msg || `קנה המידה נקבע: רוחב השרטוט ${(D.iw * D.mpp).toFixed(2)} מ׳`); }
  function pick(x, y, px, py) { openPop(x, y, '<h4>מה מציבים כאן?</h4><div class="mpl-grid">' + PRODUCTS.map(([id, n]) => `<button class="mpl-tile" data-p="${id}"><img src="${THUMBS}${id}.webp" alt="" loading="lazy" decoding="async" onerror="this.style.visibility='hidden'"><span>${esc(n)}</span></button>`).join('') + '</div>'); pop.dataset.px = px; pop.dataset.py = py; }
  pop.addEventListener('keydown', e => { if (e.key === 'Enter') { const b = e.target.dataset.i === 'ratio' ? '[data-a="ratio-ok"]' : '[data-a="scale-ok"]'; pop.querySelector(b) && pop.querySelector(b).click(); } });

  /* ---------------- the regular configurator, opened for one item ---------------- */
  let ctx = null;
  /* the leg models with their pictures, as on the site's desk page: a strip above the configurator. A tap sets the leg in the open configurator */
  const LEGIMG = 'https://cdn.jsdelivr.net/gh/modulary-office/more-configurator@62dc2c6707ec7644747e4955d766d603c029f5e0/modulary/desks/';
  async function legStrip(pid, cur) {
    const box = $('.mpl-legs'); box.hidden = true; box.innerHTML = '';
    let pd; try { pd = pdata[pid] = pdata[pid] || await prod(pid); } catch (e) { return; }
    if (!ctx || ctx.product !== pid) return;
    let fr = null; (pd.product.sections || []).forEach(sec => (sec.controls || []).forEach(k => { if (k.key === 'frame' && k.options) fr = k; }));
    if (!fr) return;
    cur = cur || (pd.product.defaults || {}).frame;
    box.innerHTML = fr.options.map(o => `<button type="button" data-leg="${esc(o.v)}"${o.v === cur ? ' class="on"' : ''}><img src="${LEGIMG}${esc(o.v)}.webp" alt="" loading="lazy" decoding="async" onerror="this.closest('button').hidden=true"><span>${esc(o.label || o.v)}</span></button>`).join('');
    box.hidden = false; const on = box.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  async function openCfg(pid, c) {
    ctx = { ...c, product: pid }; const box = $('.mpl-cfg'), body = $('.mpl-cfgbody'); box.hidden = false;
    $('.mpl-cfgbar b').textContent = (PRODUCTS.find(p => p[0] === pid) || [0, ''])[1]; $('[data-a="cfg-ok"]').textContent = c.edit ? 'עדכון בשרטוט' : 'הצב בשרטוט';
    /* a new item opens in the house look, not in the product's own defaults */
    let hash = c.edit ? c.edit.hash : '';
    if (!c.edit) { try { const pd = await prod(pid); hash = encHash(sanitize(pd.product, pd.cat, pd.product.defaults)); } catch (e) { console.warn(e); } }
    legStrip(pid, c.edit && c.edit.state && c.edit.state.frame);
    if (!window.MRCFG) {
      body.innerHTML = `<div id="mrcfg-mount" data-product="${pid}" data-quote="/contact/"></div>`;
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('./mrcfg.min.css', import.meta.url).href; document.head.appendChild(l);
      try { history.replaceState(null, '', location.pathname + location.search + (hash || '')); } catch (e) {}
      await import(new URL('./mrcfg.min.js', import.meta.url).href);
    } else { const m = document.getElementById('mrcfg-mount'); delete m.dataset.name; window.MRCFG.load(pid); if (hash) { try { history.replaceState(null, '', location.pathname + location.search + hash); } catch (e) {} } }
  }
  function closeCfg() { const r = document.getElementById('mrcfg'); try { r && r.mrcfg && r.mrcfg.destroy(); } catch (e) {} $('.mpl-cfg').hidden = true; ctx = null; try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} watchUntil = performance.now() + 8000; refresh(); }
  /* show the plan again right away, whichever view is open, and once more after the layout settles */
  /* after the configurator: open a view exactly as its button does (that is what reliably brings the picture back), now and once more after a moment */
  function showView(v) { const go = () => { const b = $(`[data-v="${v}"]`); b && b.click(); }; requestAnimationFrame(go); setTimeout(go, 400); }
  /* bring an item into view in both the drawing and 3D */
  function focusOn(it) {
    const w = stage.clientWidth, h = stage.clientHeight, k = V.z / mpp(), size = Math.max(it.w || 1.4, it.d || .8);
    if (size * k < 90) V.z = Math.min(40, 90 / size * mpp());
    V.ox = w / 2 - it.px * V.z; V.oy = h / 2 - it.py * V.z;
    cam.tx = (it.px - D.iw / 2) * mpp(); cam.tz = (it.py - D.ih / 2) * mpp(); cam.r = Math.max(3.5, size * 2.6); cam.ph = Math.min(cam.ph, 1.05);
  }
  function refresh() { const go = () => { unscroll(); if (view === '3d') { size3(); if (!raf) raf = requestAnimationFrame(loop); } else draw(); }; requestAnimationFrame(go); setTimeout(go, 350); }
  function okCfg() {
    const r = document.getElementById('mrcfg'); if (!r || !r.mrcfg || !r._state) { toast('הקונפיגורטור עדיין נטען'); return; }
    const state = r._state(), parts = String(r.mrcfg.summary()).split(' | '), name = (PRODUCTS.find(p => p[0] === ctx.product) || [0, parts[0]])[1];
    const data = { product: ctx.product, name, state, hash: location.hash, sum: parts.slice(1).filter(p => !/^קוד:|₪/.test(p)).join(' · '), code: (parts.find(p => /^קוד:/.test(p)) || '').replace('קוד: ', '') };
    let it, before = null;
    if (ctx.edit) { it = ctx.edit; before = JSON.parse(JSON.stringify(it.state || {})); Object.assign(it, data); }
    else { it = { id: uid(), n: ++D.seq, px: ctx.px, py: ctx.py, rot: 0, w: 0, d: 0, ...data }; D.items.push(it); }
    const det = ctx.detect; closeCfg(); setMode(''); select(it); build(it); dirty();
    if (det) { detAlign(it); showView('2d'); return; }
    focusOn(it); showView('3d');
    if (before) setTimeout(() => askApplyAll(it, before), 650);   /* after the switch to 3D, which closes any open panel */
  }
  /* the owner's rule: after changing one item (a colour, a leg, any setting), offer to make the same change on every other item of that product.
     Only the settings that changed are copied, so the others keep their own sizes unless the size is what changed */
  function askApplyAll(it, before) {
    const S = it.state || {}, keys = Object.keys(S).filter(k => JSON.stringify(S[k]) !== JSON.stringify(before[k]));
    const others = D.items.filter(o => o !== it && o.product === it.product);
    if (!keys.length || !others.length) return;
    const patch = Object.fromEntries(keys.map(k => [k, S[k]]));
    openPop(stage.clientWidth / 2, 60, `<h4>להחיל את השינוי על כולם?</h4><small>שינית ${keys.length === 1 ? 'הגדרה אחת' : keys.length + ' הגדרות'} ב${esc(it.name)} מס׳ ${it.n}. יש בתכנון עוד ${others.length} פריטים מאותו סוג.</small>
      <div class="mpl-chips"><button type="button" class="mpl-b mpl-pri" data-all="1">החלה על כל ה-${others.length + 1}</button><button type="button" class="mpl-b" data-all="0">רק על זה</button></div>`);
    pop.onclick = async e => { const b = e.target.closest('[data-all]'); if (!b) return; e.stopPropagation(); pop.onclick = null; closePop();
      if (b.dataset.all !== '1') return;
      let n = 0; for (const o of others) { setState(o, patch); if (++n % 6 === 0) { toast(`מעדכן… ${n}/${others.length}`); await new Promise(r => setTimeout(r, 0)); } }
      list(); draw(); toast(`השינוי הוחל על ${others.length + 1} פריטים`); };
  }

  /* ---------------- items ---------------- */
  function select(it, reveal) { sel = it; list(); draw(); mark(); if (it && reveal) showCard(it); }
  /* bring the item's card into view in the list, scrolling only the list itself */
  function showCard(it) {
    const box = $('.mpl-list'), card = box.querySelector(`.mpl-it[data-id="${it.id}"]`); if (!card) return;
    const top = card.offsetTop, bot = top + card.offsetHeight;
    if (top < box.scrollTop || bot > box.scrollTop + box.clientHeight) box.scrollTo({ top: Math.max(0, top - 8), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash');
  }
  function remove(it) { const i = D.items.indexOf(it); if (i < 0) return; D.items.splice(i, 1); dispose(it.id); if (sel === it) sel = null; undo = { it, i }; dirty(); list(); draw();
    toast(`פריט ${it.n} הוסר`, 'ביטול', () => { D.items.splice(Math.min(undo.i, D.items.length), 0, undo.it); build(undo.it); dirty(); }); }
  function dup(it) { const o = JSON.parse(JSON.stringify(it)); o.id = uid(); o.n = ++D.seq; const c = Math.cos(rad(it.rot)), sn = Math.sin(rad(it.rot)), a = ((it.w || 1.4) + .35) / mpp(), b = .35 / mpp(); o.px += c * a - sn * b; o.py += sn * a + c * b; D.items.push(o); select(o); build(o); dirty(); return o; }
  const pdata = {};                                 /* product + catalogs, once loaded */
  const shownC = (c, S) => !c.showWhen || Object.entries(c.showWhen).every(([k, v]) => Array.isArray(v) ? v.includes(S[k]) : S[k] === v);
  function quick(it) {
    const pd = pdata[it.product]; if (!pd) return '';
    const S = it.state, ctrls = controlsOf(pd.product);
    return QUICK.map(k => ctrls.find(c => c.key === k && (c.type === 'seg' || c.type === 'stepper') && shownC(c, S))).filter(Boolean).map(c => {
      let opts = c.type === 'stepper' ? Array.from({ length: c.max - c.min + 1 }, (_, i) => ({ v: c.min + i, label: String(c.min + i) })) : optionList(c, S);
      if (!opts.some(o => o.v === S[c.key])) opts = [{ v: S[c.key], label: String(S[c.key]) }, ...opts];
      if (opts.length < 2) return '';
      const unit = c.num && c.key !== 'n' && !/ס״מ/.test(c.label) ? ' ס״מ' : '';
      return `<label>${esc(c.label)}<select data-q="${c.key}">${opts.map(o => `<option value="${esc(JSON.stringify(o.v))}"${o.v === S[c.key] ? ' selected' : ''}>${esc(o.label)}${/^\d+$/.test(o.label) ? unit : ''}</option>`).join('')}</select></label>`;
    }).join('');
  }
  function list() {
    $('.mpl-list').innerHTML = D.items.map(it => { const side = it.state && (it.state.ret === 'right' || it.state.ret === 'left'), q = quick(it);
      return `<div class="mpl-it${it === sel ? ' sel' : ''}" data-id="${it.id}"><h5><i>${it.n}</i>${esc(it.name)}</h5>${q ? `<div class="mpl-q">${q}</div>` : ''}<p>${esc(it.sum || '')}</p>
      <div class="acts"><button data-i="edit">עריכה</button><button data-i="dup">שכפול</button>${side ? `<button data-i="mirror" title="עותק נוסף עם השלוחה בצד השני">שכפול, שלוחה ${it.state.ret === 'right' ? 'משמאל' : 'מימין'}</button>` : ''}<button data-i="rot">סיבוב 90°</button><button data-i="del">הסרה</button></div></div>`; }).join('');
  }
  /* change one setting of an item: checked against the product's rules, the summary rewritten, the model rebuilt */
  function setState(it, patch) {
    const pd = pdata[it.product]; if (!pd) return;
    const S = sanitize(pd.product, pd.cat, { ...it.state, ...patch });
    it.state = S; it.hash = encHash(S);
    try { const u = pd.family.ui(pd.product, pd.cat, S); it.sum = u.summary().map(x => String(x).replace(/<[^>]+>/g, '').trim()).filter(x => x && !/^[·\s]+$/.test(x)).join(' · '); if (u.code) it.code = u.code(); } catch (e) { console.error(e); }
    build(it); dirty();
  }
  function warn() { $('.mpl-warn').textContent = img && !D.mpp ? 'עדיין לא נקבע קנה מידה, ולכן גודל הרהיטים ביחס לשרטוט אינו נכון. לחץ על ״קנה מידה״.' : ''; }
  function groups() { const g = new Map(); D.items.forEach(it => { const k = it.product + '|' + JSON.stringify(it.state); const e = g.get(k) || { it, q: 0, ns: [] }; e.q++; e.ns.push(it.n); g.set(k, e); }); return [...g.values()]; }
  function listText() { return groups().map(g => `${g.q} × ${g.it.name} (${g.it.sum})${g.it.code ? ' · קוד ' + g.it.code : ''} · מס׳ בשרטוט: ${g.ns.join(', ')}`).join('\n'); }

  /* ---------------- drawing in ---------------- */
  function setPlan(url, iw, ih, ptpp, fresh) {
    return new Promise(res => { const im = new Image(); im.onload = () => { img = im; D.img = url; D.iw = iw || im.naturalWidth; D.ih = ih || im.naturalHeight; if (fresh) { D.mpp = 0; D.ptpp = ptpp || 0; }
      $('.mpl-empty').hidden = true; $('.mpl-zoom').hidden = false; $$('[data-a="scale"],[data-a="add"],[data-a="detect"],[data-a="look"],[data-a="chairs"]').forEach(b => { b.disabled = false; }); fit(); planTo3D(); D.items.forEach(place); warn(); draw(); res(); }; im.onerror = () => { toast('לא הצלחתי לפתוח את התמונה'); res(); }; im.src = url; });
  }
  async function loadFile(f) {
    if (!f) return;
    try {
      let c = document.createElement('canvas'), ptpp = 0, ratio = -1;
      if (/pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)) {
        hint.textContent = 'פותח את ה-PDF…';
        const pdfjs = await import(PDFJS + 'pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
        const buf = await f.arrayBuffer(); pdfBytes = buf.slice(0); idb.set('pdf', pdfBytes); D.walls = null; buildArch();
        const doc = await pdfjs.getDocument({ data: buf }).promise, page = await doc.getPage(1), v1 = page.getViewport({ scale: 1 }), s = Math.min(4, 3200 / Math.max(v1.width, v1.height)), vp = page.getViewport({ scale: s });
        pdfS = s; D.pdfS = s; try { const tc = await page.getTextContent(), ws = writtenScale(tc.items.map(i => i.str)); ratio = ws.r; ratioAll = ws.all; } catch (e) { ratio = 0; ratioAll = []; } c.width = Math.round(vp.width); c.height = Math.round(vp.height); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await page.render({ canvasContext: g, viewport: vp }).promise; ptpp = 1 / s;
        if (doc.numPages > 1) toast(`ב-PDF יש ${doc.numPages} עמודים. נפתח העמוד הראשון`);
      } else {
        pdfBytes = null; D.pdfS = 0; D.walls = null; buildArch();
        const bmp = await createImageBitmap(f), s = Math.min(1, 3200 / Math.max(bmp.width, bmp.height)); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
      }
      hint.textContent = '';
      /* a new drawing starts clean: the items of the previous drawing do not belong on it. They are kept aside (and in the browser's store) and one tap brings them back */
      const old = D.items.slice(), kx = D.iw ? c.width / D.iw : 1, ky = D.ih ? c.height / D.ih : 1;
      if (old.length) { detEnd(); closePop(); idb.set('prev-items', JSON.parse(JSON.stringify(old))); D.items = []; sel = null; list(); }
      Object.keys(rt).forEach(dispose);   /* every model in the scene goes with the old drawing, also one left behind by an earlier slip */
      await setPlan(c.toDataURL('image/jpeg', .9), c.width, c.height, ptpp, true); dirty();
      if (old.length) setTimeout(() => toast(`שרטוט חדש: ${old.length} הפריטים מהשרטוט הקודם הוסרו`, 'החזרה', () => { old.forEach(it => { it.px *= kx; it.py *= ky; D.items.push(it); build(it); }); list(); draw(); dirty(); }), 300);
      if (ratio >= 0 && ptpp) setupCheck(ratio);
      else setMode('scale');
    } catch (e) { console.error(e); hint.textContent = ''; toast('לא הצלחתי לפתוח את הקובץ'); }
  }
  async function loadProject(d) { if (!d || !Array.isArray(d.items)) { toast('זה לא קובץ פרויקט של תכנון חלל'); return; } Object.keys(rt).forEach(dispose); D = { v: 1, img: '', iw: 0, ih: 0, mpp: 0, ptpp: 0, seq: 0, ...d }; sel = null; if (D.img) await setPlan(D.img, D.iw, D.ih, D.ptpp, false); pdfS = D.pdfS || 0; buildArch(); list(); const mine = D; hist = []; snapD = D; hsnap = JSON.stringify(D.items); $('[data-a="undo"]').disabled = true; for (const it of mine.items) { if (D !== mine || !D.items.includes(it)) break; await build(it); } }   /* a new drawing or a new plan started meanwhile: stop bringing the old items in */

  /* ---------------- buttons ---------------- */
  el.addEventListener('click', e => {
    const zb = e.target.closest('[data-z]');
    if (zb) { const f = zb.dataset.z;
      if (view === '3d') { if (f === 'fit') { cam.r = Math.max(D.iw, D.ih) * mpp() * 1.5 + 3; cam.tx = cam.tz = 0; } else cam.r = Math.max(1.5, Math.min(250, cam.r * (f === 'in' ? .8 : 1.25))); return; }
      if (f === 'fit') fit(); else { const k = f === 'in' ? 1.25 : .8, cx2 = stage.clientWidth / 2, cy2 = stage.clientHeight / 2, [ix, iy] = toImg(cx2, cy2); V.z = Math.max(.02, Math.min(40, V.z * k)); V.ox = cx2 - ix * V.z; V.oy = cy2 - iy * V.z; }
      draw(); return; }
    const lg = e.target.closest('[data-leg]');
    if (lg) { const r = document.getElementById('mrcfg'); if (r && r._set) { r._set({ frame: lg.dataset.leg }); el.querySelectorAll('.mpl-legs button').forEach(b => b.classList.toggle('on', b === lg)); } else toast('הקונפיגורטור עדיין נטען'); return; }
    if (e.target.closest('.mpl-cfgbody')) return;                    /* the configurator's own buttons (its options use data-v too) are not the planner's */
    const t = e.target.closest('[data-a],[data-v],[data-p],[data-i]'); if (!t) return;
    if (t.dataset.v) { view = t.dataset.v; mark(); $$('[data-v]').forEach(b => b.classList.toggle('on', b === t)); cv.hidden = view !== '2d'; $('.mpl-3d').hidden = view !== '3d'; closePop(); setMode('');
      if (view === '3d') { size3(); if (!raf) raf = requestAnimationFrame(loop); hint.textContent = img ? 'גרירת פריט: הזזה · העיגול הצהוב: סיבוב הפריט · גרירה ברקע: סיבוב המבט · גלגלת: זום' : ''; } else draw(); return; }
    if (t.dataset.p) { const c = { px: +pop.dataset.px, py: +pop.dataset.py }; closePop(); openCfg(t.dataset.p, c); return; }
    const it = t.closest('.mpl-it') && D.items.find(i => i.id === t.closest('.mpl-it').dataset.id);
    if (it && t.dataset.i) { if (t.dataset.i === 'edit') openCfg(it.product, { edit: it }); else if (t.dataset.i === 'dup') dup(it); else if (t.dataset.i === 'mirror') { const o = dup(it); setState(o, { ret: it.state.ret === 'right' ? 'left' : 'right' }); } else if (t.dataset.i === 'del') remove(it); else { it.rot = (it.rot + 90) % 360; place(it); dirty(); draw(); } return; }
    switch (t.dataset.a) {
      case 'upload': $('[data-f="plan"]').click(); break;
      case 'detect': if (view !== '2d') $('[data-v="2d"]').click(); detMenu(t); break;
      case 'look': lookMenu(t); break;
      case 'side': { const mn = $('.mpl-main'), w0 = stage.clientWidth, h0 = stage.clientHeight, [ix, iy] = toImg(w0 / 2, h0 / 2), off = mn.classList.toggle('noside');
        t.textContent = off ? '›' : '‹'; t.setAttribute('aria-label', off ? 'הצגת רשימת הפריטים' : 'הסתרת רשימת הפריטים');
        try { localStorage.setItem('mpl-noside', off ? '1' : ''); } catch (e2) {}
        /* the drawing keeps its centre, and grows with the room it gets */
        const w1 = stage.clientWidth, h1 = stage.clientHeight; if (D.iw && view === '2d') { V.z *= (w1 / w0) || 1; V.ox = w1 / 2 - ix * V.z; V.oy = h1 / 2 - iy * V.z; draw(); } break; }
      case 'scale': if (view !== '2d') $('[data-v="2d"]').click(); setMode(mode === 'scale' ? '' : 'scale'); break;
      case 'add': if (view !== '2d') $('[data-v="2d"]').click(); setMode(mode === 'add' ? '' : 'add'); break;
      case 'scale-ok': { const cm = parseFloat(pop.querySelector('[data-i="cm"]').value.replace(',', '.')), dpx = Math.hypot(sc2[1][0] - sc2[0][0], sc2[1][1] - sc2[0][1]); scaleSet(cm / 100 / dpx); break; }
      case 'ratio-ok': scaleSet(.0254 / 72 * D.ptpp * parseFloat(pop.querySelector('[data-i="ratio"]').value)); break;
      case 'cfg-ok': okCfg(); break;
      case 'cfg-cancel': closeCfg(); showView(view); break;
      case 'copy': { if (!D.items.length) { toast('אין עדיין פריטים'); break; } const tx = listText(); (navigator.clipboard ? navigator.clipboard.writeText(tx) : Promise.reject()).then(() => toast('הרשימה הועתקה'), () => { openPop(stage.clientWidth / 2, 60, `<h4>רשימת הפריטים</h4><textarea readonly style="width:320px;height:160px;font:inherit">${esc(tx)}</textarea>`); pop.querySelector('textarea').select(); }); break; }
      case 'save': { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(D)], { type: 'application/json' })); a.download = 'תכנון-חלל-' + new Date().toISOString().slice(0, 10) + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); break; }
      case 'open': $('[data-f="proj"]').click(); break;
      case 'undo': undoLast(); break;
      case 'chairs': addChairs(); break;
      case 'new': if (!confirm('להתחיל תכנון חדש? התכנון הנוכחי יימחק מהדפדפן. כדאי לשמור אותו קודם כקובץ.')) break; setMode(''); closePop(); Object.keys(rt).forEach(dispose); D = { v: 1, img: '', iw: 0, ih: 0, mpp: 0, ptpp: 0, seq: 0, items: [] }; img = null; sel = null; plan.visible = false; $('.mpl-empty').hidden = false; $('.mpl-zoom').hidden = true; $$('[data-a="scale"],[data-a="add"],[data-a="detect"],[data-a="look"]').forEach(b => { b.disabled = true; }); pdfBytes = null; detEnd(); buildArch(); list(); warn(); draw(); idb.set('current', D); if (view === '3d') $('[data-v="2d"]').click(); break;
    }
  });
  $('.mpl-list').addEventListener('click', e => { const c = e.target.closest('.mpl-it'); if (c && !e.target.closest('button,select,label')) select(D.items.find(i => i.id === c.dataset.id)); });
  $('.mpl-list').addEventListener('change', e => { const q = e.target.closest('select[data-q]'); if (!q) return; const it = D.items.find(i => i.id === q.closest('.mpl-it').dataset.id); if (!it) return; let v; try { v = JSON.parse(q.value); } catch (er) { v = q.value; } sel = it; const before = JSON.parse(JSON.stringify(it.state || {})); setState(it, { [q.dataset.q]: v }); list(); askApplyAll(it, before); });
  $('[data-f="plan"]').addEventListener('change', e => { loadFile(e.target.files[0]); e.target.value = ''; });
  $('[data-f="proj"]').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { await loadProject(JSON.parse(await f.text())); dirty(); } catch (er) { toast('לא הצלחתי לקרוא את הקובץ'); } });
  ['dragover', 'dragenter'].forEach(t => stage.addEventListener(t, e => { e.preventDefault(); $('.mpl-empty').classList.add('drag'); }));
  ['dragleave', 'drop'].forEach(t => stage.addEventListener(t, e => { e.preventDefault(); $('.mpl-empty').classList.remove('drag'); if (t === 'drop') loadFile(e.dataTransfer.files[0]); }));
  new ResizeObserver(() => { if (view === '3d') size3(); else draw(); }).observe(stage);
  /* the browser may drop the drawing canvas while the configurator's 3D is open (graphics memory); draw it again whenever that happens */
  cv.addEventListener('contextlost', e => e.preventDefault()); cv.addEventListener('contextrestored', () => draw());
  addEventListener('focus', () => view === '2d' && draw()); document.addEventListener('visibilitychange', () => { if (!document.hidden && view === '2d') draw(); });
  let watchUntil = 0;
  setInterval(() => {
    if (view !== '2d' || !img || !$('.mpl-cfg').hidden || document.hidden || performance.now() > watchUntil) return;
    try { if (cx.isContextLost && cx.isContextLost()) return; const dpr = cv.width / Math.max(1, stage.clientWidth), x = Math.round((V.ox + D.iw * V.z / 2) * dpr), y = Math.round((V.oy + D.ih * V.z / 2) * dpr);
      if (x > 0 && y > 0 && x < cv.width && y < cv.height && cx.getImageData(x, y, 1, 1).data[3] === 0) draw(); } catch (e) {}
  }, 700);


  /* ---------------- reading the drawing: furniture by example, X cabinets, coloured partitions, walls ---------------- */
  const CHAIR_FOR = ['office-desk', 'manager-desk'];
  const detBar = $('.mpl-det');
  function needScale() { if (D.mpp) return false; if (D.ptpp) { scaleSet(.0254 / 72 * D.ptpp * 50, 'קנה המידה נקבע ל-1:50. אם השרטוט בקנה מידה אחר, לוחצים ״קנה מידה״'); return false; } toast('קודם מגדירים קנה מידה, כדי שהזיהוי יידע מה הגודל האמיתי'); setMode('scale'); return true; }
  function detMenu(btn) {
    if (needScale()) return;
    const b = btn.getBoundingClientRect(), s0 = stage.getBoundingClientRect();
    openPop(b.left - s0.left + b.width / 2, 0, `<h4>זיהוי מהשרטוט</h4>
      <button class="mpl-opt" data-dx="all"><b>זיהוי אוטומטי</b><small>שולחנות וכיסאות, שולחנות ישיבות, ארונות עם X, מחיצות בצבע${pdfBytes ? ' וקירות' : ''}. בסוף מאשרים מה להציב</small></button>
      <button class="mpl-opt" data-dx="sample"><b>רהיט לפי דוגמה</b><small>מסמנים מלבן סביב רהיט אחד, בוחרים את המוצר שלנו, והכלי מוצא את כל הדומים לו</small></button>
      <button class="mpl-opt" data-dx="cabs"><b>ארונות שמסומנים ב-X</b><small>ארון נמוך בכל מלבן עם אלכסונים</small></button>
      <button class="mpl-opt" data-dx="parts"><b>מחיצות שמסומנות באדום או בכחול</b><small>מחיצה דקה בגובה 150 לאורך כל קו צבעוני</small></button>
      <button class="mpl-opt" data-dx="walls"${pdfBytes ? '' : ' disabled'}><b>קירות וחזית זכוכית</b><small>${pdfBytes ? 'קירות עם פתחים בדלתות, וחלונות בחזית. רואים אותם בתלת מימד' : 'רק מקובץ PDF של האדריכל'}</small></button>`);
  }
  function detBarSet(html) { detBar.innerHTML = html; detBar.hidden = !html; }
  function detEnd() { DET.stage = ''; DET.show = 'all'; DET.drag = DET.rect = null; DET.cand = []; DET.kind = ''; if (mode === 'dsel') setMode(''); detBarSet(''); draw(); }
  let cvBusy = false;
  async function withCV(msg, fn) {
    if (cvBusy) return; cvBusy = true; detBarSet(`<span class="mpl-spin"></span><span>${esc(msg)}</span>`);
    try { const cvm = await loadCV(); await new Promise(r => setTimeout(r, 30)); return await fn(cvm); }
    catch (e) { console.error(e); toast('הזיהוי לא הצליח. אפשר לנסות שוב'); detBarSet(''); }
    finally { cvBusy = false; }
  }
  /* the example: a rectangle dragged around one piece of furniture */
  function detSample() { detEnd(); DET.kind = 'sample'; setMode('dsel'); hint.textContent = 'גוררים מלבן סביב רהיט אחד לדוגמה, למשל שולחן עם הכיסא שלו'; loadCV().catch(() => {}); }
  function detRect() {
    const [a, b, c, d] = DET.drag; DET.drag = null; const r = { x: Math.min(a, c), y: Math.min(b, d), w: Math.abs(c - a), h: Math.abs(d - b) };
    if (r.w * mpp() < .25 || r.h * mpp() < .25) { draw(); return; }
    DET.rect = r; setMode(''); const inside = D.items.filter(it => it.px > r.x && it.px < r.x + r.w && it.py > r.y && it.py < r.y + r.h);
    if (inside.length) { DET.stage = 'align'; detAlignBar(); draw(); return; }
    const sx = V.ox + (r.x + r.w / 2) * V.z, sy = V.oy + (r.y + r.h) * V.z;
    openPop(sx, sy, '<h4>מה מסומן כאן?</h4><div class="mpl-grid">' + PRODUCTS.map(([id, n]) => `<button class="mpl-tile" data-dp="${id}"><img src="${THUMBS}${id}.webp" alt="" loading="lazy" decoding="async" onerror="this.style.visibility='hidden'"><span>${esc(n)}</span></button>`).join('') + '</div>');
    draw();
  }
  function detAlign(it) {
    const r = DET.rect; if (!r) return;
    if (it.w && it.d) { const horiz = r.w >= r.h, long = Math.max(it.w, it.d) === it.w; if (horiz !== long) { it.rot = 90; place(it); } }
    DET.stage = 'align'; detAlignBar(); draw();
  }
  function detAlignBar() {
    const desk = D.items.some(it => inRect(it) && CHAIR_FOR.includes(it.product)), chair = D.items.some(it => inRect(it) && (it.product === 'task-chair' || it.product === 'tuli'));
    detBarSet(`<span>מיישרים את הדוגמה על השרטוט: גוררים, ומסובבים בעיגול הצהוב</span>${desk && !chair ? '<button class="mpl-b" data-dx="chair">+ כיסא לדוגמה</button>' : ''}<button class="mpl-b mpl-pri" data-dx="find">חיפוש כל הדומים</button><button class="mpl-b" data-dx="end">סגירה</button>`);
  }
  const inRect = it => { const r = DET.rect; return r && it.px > r.x && it.px < r.x + r.w && it.py > r.y && it.py < r.y + r.h; };
  function detChair() {
    const desk = D.items.find(it => inRect(it) && CHAIR_FOR.includes(it.product)); if (!desk) return;
    const dd = ((desk.state && desk.state.d) || 80) / 100, oz = (-(desk.d || dd) / 2 + dd + .32) / mpp(), c = Math.cos(rad(desk.rot)), sn = Math.sin(rad(desk.rot));
    const it = { id: uid(), n: ++D.seq, px: desk.px - sn * oz, py: desk.py + c * oz, rot: (desk.rot + 180) % 360, w: .62, d: .62, product: 'tuli', name: 'כיסא טולי', state: null, hash: '', sum: '', code: '' };
    prod('tuli').then(pd => { pdata['tuli'] = pd; it.state = sanitize(pd.product, pd.cat, JSON.parse(JSON.stringify(pd.product.defaults || {}))); D.items.push(it); setState(it, {}); select(it); detAlignBar(); list(); draw(); });
  }
  let grayC = null;
  function grayAt(cvm, f) { if (grayC && grayC.f === f && grayC.img === img) return grayC.m; if (grayC) grayC.m.delete(); grayC = { f, img, m: grayOf(cvm, img, f) }; return grayC.m; }
  function detFind() {
    const r = DET.rect, group = D.items.filter(inRect); if (!r || !group.length) { toast('אין פריט בתוך המלבן'); return; }
    if (group.length === 1 && /^partition/.test(group[0].product)) { detFindBars(group[0]); return; }
    withCV('מחפש בשרטוט…', cvm => {
      const f = Math.min(1, mpp() / .02), gray = grayAt(cvm, f);
      const hits = matchAll(cvm, gray, { x: r.x * f, y: r.y * f, w: r.w * f, h: r.h * f }, .5);
      const rc = [r.x + r.w / 2, r.y + r.h / 2], minD = Math.min(r.w, r.h) * .4;
      DET.cand = hits.map(h => ({ s: h.s, k: h.k, flip: h.flip, cx: h.cx / f, cy: h.cy / f })).filter(h => Math.hypot(h.cx - rc[0], h.cy - rc[1]) > minD).map(h => {
        const th = rad(90 * h.k), c = Math.cos(th), sn = Math.sin(th);
        return { s: h.s, off: false, items: group.map(g => { let ox = g.px - rc[0], oy = g.py - rc[1], rot = g.rot, state = g.state;
          if (h.flip) { ox = -ox; rot = (360 - rot) % 360; if (state && (state.ret === 'right' || state.ret === 'left')) state = { ...state, ret: state.ret === 'right' ? 'left' : 'right' }; }
          return { src: g, px: h.cx + ox * c - oy * sn, py: h.cy + ox * sn + oy * c, rot: (rot + 90 * h.k) % 360, state, swap: state !== g.state, w: g.w, d: g.d }; }) };
      });
      /* the threshold sits in the widest gap between the scores: real copies above it, look-alikes below */
      const sc = DET.cand.map(c => c.s).slice(0, 200); let gi = -1, gw = 0; for (let i = 0; i < sc.length - 1; i++) if (sc[i] <= .97 && sc[i + 1] >= .45 && sc[i] - sc[i + 1] > gw) { gw = sc[i] - sc[i + 1]; gi = i; }
      DET.thr = gi >= 0 ? Math.max(.55, Math.min(.85, (sc[gi] + sc[gi + 1]) / 2)) : .7; DET.stage = 'review'; select(null); detReviewBar(); draw();
    });
  }
  /* a partition is a long thin line: a picture of it matches every wall. So its colour in the example is what is searched for */
  function detFindBars(sample) {
    const r = DET.rect, c = document.createElement('canvas'); c.width = Math.max(1, Math.round(r.w)); c.height = Math.max(1, Math.round(r.h));
    const g = c.getContext('2d'); g.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height).data;
    let n = 0, R = 0, G = 0, B = 0; for (let i = 0; i < d.length; i += 4) { const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); if (mx - mn > 70) { n++; R += d[i]; G += d[i + 1]; B += d[i + 2]; } }
    if (n < 12) { toast('במחיצה שסימנת אין צבע. מחיצות בשחור נראות כמו קירות, אז מסמנים אותן אחת אחת, או מבקשים מהאדריכל לצבוע אותן'); return; }
    const rgb = [R / n, G / n, B / n];
    withCV('מחפש מחיצות באותו צבע…', cvm => {
      const f = Math.min(1, mpp() / .01), cc = document.createElement('canvas'); cc.width = Math.round(D.iw * f); cc.height = Math.round(D.ih * f); cc.getContext('2d').drawImage(img, 0, 0, cc.width, cc.height);
      const rgba = cvm.imread(cc), bars = findColorBars(cvm, rgba, f, mpp(), rgb); rgba.delete();
      const pd = pdata[sample.product], st0 = sample.state || {}, ws = [80, 100, 120, 140, 160, 180];
      DET.cand = bars.filter(b => Math.hypot(b.cx - sample.px, b.cy - sample.py) * mpp() > .3).map(b => {
        const L = b.len * 100, best = ws.map(w => { const k = Math.max(1, Math.round(L / w)); return { w, k, e: Math.abs(k * w - L) - w / 1000 }; }).sort((a, z) => a.e - z.e)[0];
        const st = pd ? sanitize(pd.product, pd.cat, { ...st0, shape: 'I', w: best.w, n: best.k }) : { ...st0, w: best.w, n: best.k }, w = best.k * best.w / 100;
        return { s: 1, off: false, items: [{ src: sample, px: b.cx, py: b.cy, rot: b.rot, state: st, swap: true, w, d: .05 }] }; });
      DET.thr = 0; DET.kind = 'parts'; DET.stage = 'review'; select(null); detReviewBar(); draw();
      if (!DET.cand.length) toast('לא מצאתי עוד קווים בצבע הזה');
    });
  }
  const live = ok => DET.cand.filter(c => !c.off && c.s >= DET.thr && (!ok || c.st !== 'check'));
  const TYPE_N = { bench: ['עמדה משותפת', 'עמדות משותפות'], pod: ['עמדה במחיצה פריימלס', 'עמדות במחיצות פריימלס'], desk: ['שולחן עבודה', 'שולחנות עבודה'], meeting: ['שולחן ישיבות', 'שולחנות ישיבות'], counter: ['דלפק קבלה', 'דלפקי קבלה'], round: ['שולחן עגול', 'שולחנות עגולים'], cabinet: ['ארון', 'ארונות'], partition: ['מחיצה', 'מחיצות'] };
  function detReviewBar() {
    if (DET.kind === 'all' || DET.cand.some(c => c.st)) {
      const on = DET.cand.filter(c => !c.off), by = {}; on.forEach(c => { by[c.type] = (by[c.type] || 0) + 1; });
      const okN = on.filter(c => c.st !== 'check').length, chk = on.length - okN, offN = DET.cand.length - on.length;
      const nOk = live(true).reduce((k, c) => k + c.items.length, 0), nAll = live().reduce((k, c) => k + c.items.length, 0);
      const types = Object.entries(by).map(([k, n]) => `${n} ${(TYPE_N[k] || [k, k])[n === 1 ? 0 : 1]}`).join(' · ') || 'לא נמצא דבר';
      detBarSet(`<span><b>${types}</b><br><small>✓ ${okN} ודאיים · ? ${chk} דורשים בדיקה${offN ? ` · ✕ ${offN} נדחו` : ''}. לחיצה על סימון: דחייה או החזרה</small></span>`
        + (chk ? `<button class="mpl-b${DET.show === 'check' ? ' on' : ''}" data-dx="flt">${DET.show === 'check' ? 'הצגת הכל' : 'רק הדורשים בדיקה'}</button>` : '')
        + (DET.cand.some(c => c.all) ? `<button class="mpl-b${DET.chairs ? ' on' : ''}" data-dx="chairs">${DET.chairs ? '✓ עם כיסאות' : '+ הוספת כיסאות'}</button>` : '')
        + `<button class="mpl-b mpl-pri" data-dx="placeok"${nOk ? '' : ' disabled'}>הצבת הוודאיים (${nOk} פריטים)</button>`
        + (chk ? `<button class="mpl-b" data-dx="place"${nAll ? '' : ' disabled'}>הצבת הכל (${nAll})</button>` : '')
        + `<button class="mpl-b" data-dx="end">ביטול</button>`);
      return;
    }
    const n = live().reduce((k, c) => k + c.items.length, 0), what = DET.kind === 'cabs' ? 'ארונות' : DET.kind === 'parts' ? 'מחיצות' : DET.kind === 'all' ? 'פריטים' : 'מקומות';
    detBarSet(`<span>נמצאו <b>${n}</b> ${what}. לחיצה על סימון מבטלת אותו</span>${DET.kind === 'sample' && DET.cand.length ? `<label class="mpl-thr">רגישות<input type="range" min="0.5" max="0.95" step="0.01" value="${DET.thr}" dir="ltr"></label>` : ''}<button class="mpl-b mpl-pri" data-dx="place"${n ? '' : ' disabled'}>הצבה של ${n}</button><button class="mpl-b" data-dx="end">ביטול</button>`);
    const sl = detBar.querySelector('input[type=range]'); if (sl) sl.oninput = () => { DET.thr = 1.45 - +sl.value; const b = detBar.querySelector('[data-dx=place]'), m = live().reduce((k, c) => k + c.items.length, 0); b.textContent = `הצבה של ${m}`; b.disabled = !m; detBar.querySelector('span b').textContent = m; draw(); };
    if (sl) sl.value = 1.45 - DET.thr;
  }
  function detTap(px, py) {
    const c = DET.cand.filter(c => c.s >= DET.thr).find(c => c.items.some(i => Math.abs(i.px - px) * mpp() < Math.max(i.w || .6, i.d || .6) / 2 && Math.abs(i.py - py) * mpp() < Math.max(i.w || .6, i.d || .6) / 2));
    if (c) { c.off = !c.off; if (c.why) toast((c.off ? 'נדחה. ' : 'הוחזר. ') + c.why); detReviewBar(); draw(); }
  }
  async function detPlace(onlyOk) {
    const todo = live(onlyOk === true); let n = 0;
    /* the chairs the drawing shows but were left out (chairs are an option): kept with the plan, so "+ הוספת כיסאות" places them later without detecting again (v1.80.4) */
    if (!DET.chairs) { const isCh = i => /^(task-chair|tuli|guest-chair)$/.test(i.src.product); D.chairsQ = D.chairsQ || [];
      todo.forEach(c => { if (!c.all) return; const base = c.all.find(i => !isCh(i)); c.all.filter(isCh).forEach(i => D.chairsQ.push({ src: i.src, px: i.px, py: i.py, rot: i.rot, state: i.state, bx: base ? base.px : i.px, by: base ? base.py : i.py, bp: base ? base.src.product : '' })); }); }
    for (const c of todo) for (const i of c.items) {
      const org = o => { const a = rad(o.rot || 0), x = o.ox || 0, z = o.oz || 0; return [o.px - (x * Math.cos(a) - z * Math.sin(a)) / mpp(), o.py - (x * Math.sin(a) + z * Math.cos(a)) / mpp()]; };
      if (D.items.some(o => { const [qx, qy] = org(o); return o.product === i.src.product && Math.hypot(qx - i.px, qy - i.py) * mpp() < .25; })) continue;
      const it = JSON.parse(JSON.stringify(i.src)); Object.assign(it, { id: uid(), n: ++D.seq, px: i.px, py: i.py, rot: i.rot, ox: 0, oz: 0, state: JSON.parse(JSON.stringify(i.state)) });
      if (!it.name) it.name = (PRODUCTS.find(p => p[0] === it.product) || [0, it.product])[1];
      D.items.push(it); n++; if (n % 8 === 0) { detBarSet(`<span class="mpl-spin"></span><span>מציב… ${n}</span>`); await new Promise(r => setTimeout(r, 0)); }
      if (!pdata[it.product]) pdata[it.product] = await prod(it.product);
      if (i.swap || !it.sum) setState(it, {}); else build(it);
    }
    detEnd(); list(); dirty(); draw(); toast(n ? `נוספו ${n} פריטים` : 'כל הפריטים כבר היו בשרטוט');
  }
  /* "+ הוספת כיסאות" (v1.80.4): the chairs the detection saw, for the furniture still in the plan, and a work chair in front of every desk that has none.
     A desk's work chair sits on its local +y, half its depth and 30 cm out, facing it (as the detection places it) */
  async function addChairs() {
    const isCh = p => /^(task-chair|tuli|guest-chair)$/.test(p), m = mpp(), add = [];
    const chairs = () => D.items.filter(o => isCh(o.product)).concat(add);
    const near = (x, y, r) => chairs().some(o => Math.hypot(o.px - x, o.py - y) * m < r);
    (D.chairsQ || []).forEach(q => { if (q.bp && !D.items.some(o => o.product === q.bp && Math.hypot(o.px - q.bx, o.py - q.by) * m < .3)) return; if (near(q.px, q.py, .3)) return;
      const it = JSON.parse(JSON.stringify(q.src)); Object.assign(it, { px: q.px, py: q.py, rot: q.rot, ox: 0, oz: 0, state: JSON.parse(JSON.stringify(q.state)) }); add.push(it); });
    const pdT = pdata.tuli = pdata.tuli || await prod('tuli');
    D.items.filter(o => /^(office-desk|manager-desk)$/.test(o.product)).forEach(o => { const a = rad(o.rot || 0), off = ((o.d || .7) / 2 + .3) / m, x = o.px - Math.sin(a) * off, y = o.py + Math.cos(a) * off;
      if (near(x, y, .55)) return; const st = sanitize(pdT.product, pdT.cat, JSON.parse(JSON.stringify(pdT.product.defaults || {})));
      add.push({ product: 'tuli', name: 'כיסא טולי', px: x, py: y, rot: ((o.rot || 0) + 180) % 360, ox: 0, oz: 0, w: .62, d: .62, state: st }); });
    if (!add.length) { toast('לכל השולחנות כבר יש כיסאות'); return; }
    for (const it of add) { Object.assign(it, { id: uid(), n: ++D.seq }); if (!it.name) it.name = (PRODUCTS.find(p => p[0] === it.product) || [0, it.product])[1]; D.items.push(it);
      if (!pdata[it.product]) pdata[it.product] = await prod(it.product); setState(it, {}); }
    list(); dirty(); draw(); toast(`נוספו ${add.length} כיסאות`, 'ביטול', () => undoLast());
  }
  function detDraw() {
    const k = V.z / mpp(), S = (x, y) => [V.ox + x * V.z, V.oy + y * V.z];
    if (DET.drag || (DET.rect && DET.stage === 'align')) { const [a, b, c, d] = DET.drag || [DET.rect.x, DET.rect.y, DET.rect.x + DET.rect.w, DET.rect.y + DET.rect.h], p = S(Math.min(a, c), Math.min(b, d));
      cx.save(); cx.setLineDash([6, 4]); cx.lineWidth = 2; cx.strokeStyle = '#d4380d'; cx.fillStyle = 'rgba(212,56,13,.06)'; cx.fillRect(p[0], p[1], Math.abs(c - a) * V.z, Math.abs(d - b) * V.z); cx.strokeRect(p[0], p[1], Math.abs(c - a) * V.z, Math.abs(d - b) * V.z); cx.restore(); }
    if (DET.stage !== 'review') return;
    DET.cand.forEach(c => { if (c.s < DET.thr) return;
      const chk = c.st === 'check', dim = DET.show === 'check' && !chk;
      cx.save(); if (dim) cx.globalAlpha = .25;
      const boxes = c.items.map(i => ({ px: i.px, py: i.py, rot: i.rot, w: i.w, d: i.d })); c.items.forEach(i => { if (i.ret) boxes.push({ px: i.ret.px, py: i.ret.py, rot: i.ret.rot, w: i.ret.w, d: i.ret.d }); });
      boxes.forEach((i, bi) => { const [x, y] = S(i.px, i.py); cx.save(); cx.translate(x, y); cx.rotate(rad(i.rot)); const w = (i.w || .6) * k, d = (i.d || .6) * k;
        cx.fillStyle = c.off ? 'rgba(120,120,120,.10)' : chk ? 'rgba(230,120,20,.28)' : 'rgba(245,197,24,.32)'; cx.strokeStyle = c.off ? '#9a948a' : chk ? '#c2410c' : '#b8860b'; cx.lineWidth = 1.5; if (c.off || chk) cx.setLineDash([4, 3]);
        cx.fillRect(-w / 2, -d / 2, w, d); cx.strokeRect(-w / 2, -d / 2, w, d); if (!c.off && bi === 0 && !/^(task-chair|tuli)$/.test(c.items[0].src.product)) { cx.setLineDash([]); cx.beginPath(); cx.moveTo(-w / 4, d / 2 - 2); cx.lineTo(0, d / 2 + 5); cx.lineTo(w / 4, d / 2 - 2); cx.stroke(); } cx.restore(); });
      /* the status as a sign, not only a colour: ✓ sure, ? needs a look, ✕ rejected */
      if (c.st) { const [x, y] = S(c.items[0].px, c.items[0].py), r = Math.max(7, Math.min(13, .22 * k));
        cx.setLineDash([]); cx.beginPath(); cx.arc(x, y, r, 0, Math.PI * 2); cx.fillStyle = c.off ? '#9a948a' : chk ? '#c2410c' : '#1f7a3a'; cx.fill(); cx.lineWidth = 1.5; cx.strokeStyle = '#fff'; cx.stroke();
        cx.fillStyle = '#fff'; cx.font = `700 ${Math.round(r * 1.3)}px system-ui,sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(c.off ? '✕' : chk ? '?' : '✓', x, y + 1); }
      cx.restore();
    });
  }
  /* cabinets drawn as a box with an X */
  const snap = (v, arr) => arr.reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a);
  /* the nearest standard size when within 4 cm of one, otherwise the drawn size to 5 cm (90, 175 …) */
  const fitW = (v, arr) => { const n = snap(v, arr); return Math.abs(n - v) <= 1.5 ? n : Math.round(v); };   /* the drawing is to scale: 183 stays 183 (owner's rule, v1.80.2) */
  function detCabs() { detEnd(); DET.kind = 'cabs'; withCV('מחפש ארונות…', async cvm => { DET.cand = await cabCands(cvm); DET.thr = 0; DET.stage = 'review'; detReviewBar(); draw(); if (!DET.cand.length) toast('לא מצאתי מלבנים עם X בשרטוט'); }); }
  async function cabCands(cvm) {
    {
      const pd = pdata['cabinet-low'] = await prod('cabinet-low'), f = Math.min(1, mpp() / .012), gray = grayAt(cvm, f);
      const skip = D.items.filter(it => !/^cabinet/.test(it.product)).map(it => ({ px: it.px, py: it.py, r: Math.max(it.w || 1, it.d || 1) / 2 / mpp() }));
      const pr = await pdfRead();
      /* from a PDF, only a box whose own two diagonals run corner to corner is a cabinet: tags, toilets and dimension marks never qualify */
      let found = pr ? pr.cabs.map(c => ({ cx: c.cx, cy: c.cy, w: c.L, d: c.S, rot: c.front ? (c.ux ? (c.front > 0 ? 0 : 180) : (c.front > 0 ? 270 : 90)) : cabBack(gray, f, mpp(), c), st: c.st, why: c.why, door: c.door })) : findCabinets(cvm, gray, f, mpp(), skip);
      /* boxes that look like an X in the picture but whose lines in the PDF are not one box with its own diagonals: kept, marked for a look */
      if (pr) { const tg = (shapeC.sh.tags || []), near = (x, y, r) => found.some(o => Math.hypot(o.cx - x, o.cy - y) * mpp() < r) || pr.tables.some(t => (t.seenRaw !== false || t.ret) && Math.abs(t.cx - x) * mpp() < t.L / 2 + .05 && Math.abs(t.cy - y) * mpp() < t.L / 2 + .05);   /* only a table that really is one (a chair or a return beside it) hides a cabinet */
        found = found.concat(findCabinets(cvm, gray, f, mpp(), skip).filter(c => !near(c.cx, c.cy, .3) && !(pr.struct || []).some(q => q.off && q.was === 'cab' && Math.hypot(q.cx - c.cx, q.cy - c.cy) * mpp() < .3) &&   /* its box was ruled out by its dashes or its layer: the picture does not bring it back (v1.93.0) */
          !tg.some(t => Math.hypot(c.cx - t[0], c.cy - t[1]) < t[2] * 1.2))
          /* what looks like an X in the picture and has curved lines in it, or stands where a chair is drawn as a box, is a chair and not a cabinet (v1.67.0) */
          .filter(c => { const hz = ((Math.round(c.rot / 90) % 2) + 2) % 2 === 0, hw = (hz ? c.w : c.d) / 2 / mpp(), hh = (hz ? c.d : c.w) / 2 / mpp();
            if ((pr.seats || []).some(q => Math.abs(q.cx - c.cx) < hw + q.w / 2 && Math.abs(q.cy - c.cy) < hh + q.h / 2)) return false;
            return (shapeC.sh.curves || []).filter(q => q[3] && q[2] * mpp() <= .7 && Math.abs(q[0] - c.cx) < hw && Math.abs(q[1] - c.cy) < hh).length < 2; })
          .map(c => ({ ...c, st: 'check', why: 'נראה כמו X בתמונה, אבל בקווי השרטוט האלכסונים לא שייכים לאותה תיבה. אולי פיר, עמוד או סימון' }))); }
      /* a box whose X is filled in solid black (two black triangles) is the mark of a shaft or a duct, never a cabinet: a cabinet's X is two thin lines */
      { const gd = gray.data, gw = gray.cols, gh = gray.rows;
        found = found.filter(c => { if (c.door) return true; const hz = ((Math.round(c.rot / 90) % 2) + 2) % 2 === 0, hw = (hz ? c.w : c.d) / 2 / mpp() * f * .82, hh = (hz ? c.d : c.w) / 2 / mpp() * f * .82, x0 = Math.max(0, Math.round(c.cx * f - hw)), x1 = Math.min(gw - 1, Math.round(c.cx * f + hw)), y0 = Math.max(0, Math.round(c.cy * f - hh)), y1 = Math.min(gh - 1, Math.round(c.cy * f + hh));
          let n = 0, dk = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { n++; if (gd[y * gw + x] < 90) dk++; }
          return !n || dk / n < .3; }); }
      /* the treads of a stair are boxes: nothing is offered on a confirmed stair, and a find on an unconfirmed comb of treads is marked for a look (v1.66.0) */
      if (pr && pr.stairs && pr.stairs.length) found = found.filter(c => { const z = inStair(pr.stairs, c.cx, c.cy, .05 / mpp()); if (!z) return true; if (z.sure) return false;
        c.st = 'check'; c.why = 'עומד על מה שנראה כמו מדרגות (קווים מקבילים במרווח קבוע), בלי חץ או קו שבירה שמאשרים'; return true; });
      const base = JSON.parse(JSON.stringify(pd.product.defaults || {}));
      /* same colours as the desks already placed, when there are any */
      const dk = D.items.find(i => CHAIR_FOR.includes(i.product) && i.state && i.state.decor); if (dk) Object.assign(base, { body: dk.state.rbody || dk.state.decor, face: dk.state.decor });
      return found.map(c => { const st = sanitize(pd.product, pd.cat, { ...base, w: snap(c.w * 100, [80, 120, 160, 200, 240]), d: snap(c.d * 100, [40, 50, 60]) });
        return { s: 1, off: false, type: 'cabinet', st: c.st || 'ok', why: c.why || '', items: [{ src: { product: 'cabinet-low', name: 'ארון נמוך', state: st, w: st.w / 100, d: st.d / 100 + .04 }, px: c.cx, py: c.cy, rot: c.rot, state: st, swap: false, w: st.w / 100, d: st.d / 100 + .04 }] }; });
    }
  }
  /* partitions marked in red or blue: 150 cm, fabric above a melamine half */
  const PART = { shape: 'I', h: 150, fill: 'combo', fab: 'rm002', dec: 'm3207', ral: '9016', top: 'none' };
  function detParts() { detEnd(); DET.kind = 'parts'; DET.pod = 'color'; withCV('מחפש קווים צבעוניים…', async cvm => { DET.cand = await partCands(cvm); DET.thr = 0; DET.stage = 'review'; detReviewBar(); draw(); if (!DET.cand.length) toast('לא מצאתי קווים אדומים או כחולים'); }); }
  /* desks and meeting tables, each with its chairs: the work chair on the side the drawing shows one, two guest chairs facing it when drawn,
     chairs all round a meeting table */
  /* the PDF's rectangles, read once per file and sorted again at each scale */
  let shapeC = null;
  async function pdfRead() {
    if (!pdfBytes) return null;
    if (!shapeC || shapeC.b !== pdfBytes) { const pdfjs = await import(PDFJS + 'pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs'; shapeC = { b: pdfBytes, sh: await pdfShapes(pdfjs, pdfBytes, pdfS || D.pdfS || 1) }; }
    if (shapeC.r && shapeC.m === mpp()) return shapeC.r;                    /* one reading per scale, so the chair sides found for the desks reach the partitions */
    const r = classifyRects(shapeC.sh.rects, mpp(), shapeC.sh.thin, { hs: shapeC.sh.hs, vs: shapeC.sh.vs, curves: shapeC.sh.curves, sl: shapeC.sh.sl, texts: shapeC.sh.texts, soft: shapeC.sh.soft, ells: shapeC.sh.ells, rounds: shapeC.sh.rounds });   /* rounds: the round table standing on a rug (the rule of v1.95.0 never received them; fixed in v1.97.0) */
    /* the curves inside a confirmed stair (a curved walking line, a round break mark) are not chairs */
    r.curves = chairPieces(shapeC.sh, mpp()).filter(c => !inStair(r.stairs, c[0], c[1], 0, true));
    /* the swing of a door, of the small leaf of a double door or of a cupboard's door is a quarter circle drawn alone: not a chair (v1.86.0) */
    { const sw = new Set(swingArcs(shapeC.sh.curves, mpp())); if (sw.size) r.curves = r.curves.filter(c => !sw.has(c)); r.swings = [...sw]; }
    /* chairs drawn as a box with a back strip and no curve count like chairs drawn with arcs (v1.67.0) */
    if (r.seats && r.seats.length) r.curves = r.curves.concat(seatPieces(r.seats, mpp()));
    shapeC.r = r; shapeC.m = mpp(); return r;
  }
  /* the frameless screens touching a desk: along it on the side away from the chair, or closing one of its ends. Marks them used */
  function podFor(t, pr, s) {
    if (!pr || !pr.parts || t.kind !== 'desk' || t.ret || t.wide || t.L > 1.85 || t.open === false) return null;   /* a desk with a return, or a long one, is a manager's desk and never a booth (v1.79.0) */
    const g = .08 / mpp(), touch = q => t.x0 - g < q.x1 && q.x0 - g < t.x1 && t.y0 - g < q.y1 && q.y0 - g < t.y1;
    const side = q => Math.sign((q.cx - t.cx) * -t.uy + (q.cy - t.cy) * t.ux);
    const mine = pr.parts.filter(q => touch(q) && (q.ux === t.ux ? side(q) === -s : true));
    if (!mine.length) return null;
    mine.forEach(q => { q.used = true; });
    const caps = mine.filter(q => q.ux !== t.ux && q.L <= t.S + .95);   /* a screen across the ends of a row of desks says nothing of one desk's depth */
    return { d: caps.length ? snap(Math.max(...caps.map(q => q.L)) * 100, [60, 80, 100, 120, 140, 160]) : 120 };
  }
  async function tableCands(cvm) {
    const [pdDesk, pdMeet, pdChair, pdPod] = await Promise.all(['office-desk', 'meeting-table', 'tuli', 'partition-frameless'].map(async id => (pdata[id] = pdata[id] || await prod(id))));
    const f = Math.min(1, mpp() / .015), gray = grayAt(cvm, f), pr = await pdfRead();
    if (pr && pr.parts) pr.parts.forEach(q => { q.used = false; });
    let found;
    if (pr && pr.tables.length) { const tx = shapeC.sh.texts || [];
      /* a box full of writing (six lines or more) is a note or a title cell, not a table */
      found = pr.tables.filter(t => tx.reduce((k, q) => k + (q[0] > t.x0 && q[0] < t.x1 && q[1] > t.y0 && q[1] < t.y1 ? 1 : 0), 0) < 6); seatSides(gray, f, mpp(), found, pr.rets, pr.curves); /* an L-shaped desk: the worker sits in the inner corner, on the side the return reaches out to. This holds whatever chairs are drawn */
      found.forEach(t => { t.seenRaw = !!t.seen; });
      /* dining, café and high tables (v1.98.0): chairs drawn on three sides of a desk-sized table and more (or on two sides of a nearly square one), or a row of stools along it:
         people sit round it, and it is not one person's work desk. It stays, marked for a look. A nearly square table whose chairs stand only at the two sides the reading
         took for its ends counts as a table with chairs (it was dropped as a table with no chair in a plan that draws chairs) */
      { const oth = found.concat(pr.rets || []), rd = shapeC.sh.rounds || [];
        found.forEach(t => { if (t.kind !== 'desk' || t.ret || t.x0 === undefined || t.struct || t.cell || t.slab || t.lsh) return;
          const sr = seatsRound(pr.curves, mpp(), t, oth), dw = dineWhy(t, sr), sw = dw ? '' : stoolWhy(t, stoolRow(rd, mpp(), t)); if (!dw && !sw) return;
          t.dine = dw || sw; if (dw && !t.seen && sr.ends) { t.seen = true; t.seenRaw = true; t.sit = t.sit || 1; } }); }
      /* a counter's shelf on a long table (v1.89.0): one line along the whole table leaves a band of 18–42 cm on one side, all the chairs are on the other side
         (two and more; one is enough for a box read only for its shelf), and no wall runs along the shelf's side: a reception counter. A box read only for its shelf
         that is not a counter is dropped */
      { const ln = { hs: shapeC.sh.hs, vs: shapeC.sh.vs };
        found = found.filter(t => { if (t.kind !== 'meeting' || t.x0 === undefined || t.soft) return true; const sh = counterShelf(ln, mpp(), t), as = shelfCounter(t, sh);
          if (as && as.as === 'counter' && inkBeside(gray, f, mpp(), t, sh.side) <= .45) t.shelfC = { ...as, depth: sh.depth }; return !t.shelfBox || !!t.shelfC; }); }
      /* a desk read from an L-shaped outline (v1.87.0) stays only with a chair drawn at it, when the plan draws chairs at any desk: without one the same outline is a kitchen run, a counter or a bench */
      { const any = found.some(t => t.kind === 'desk' && t.seenRaw); if (any) found = found.filter(t => !t.lsh || t.seenRaw); }
      /* the same for a desk that is a cell of a long slab cut by lines (v1.88.0): without a chair it may be a run of joinery, a tiled top or a table of a schedule */
      { const any = found.some(t => t.kind === 'desk' && t.seenRaw); if (any) found = found.filter(t => !t.cell || t.seenRaw); }
      /* a table read from a rounded outline (rounded corners, an oval, a boat) stays only with chairs on both long sides (v1.83.0) */
      found = found.filter(softKeep);
      /* a table with a sink in it is a kitchen island or a bar: not ours to place as a table, and its stools are not office chairs (owner's rule, v1.79.0) */
      DET.sinks = found.filter(t => t.sink).length; found = found.filter(t => !t.sink);
      /* sofas, armchairs and the coffee tables before them (v1.84.0) are taken out when the boxes are sorted: only counted here */
      DET.sofas = (pr.sofas || []).length; DET.coffee = (pr.coffee || []).length;
      /* chairs along both long sides of a long desk-sized box (210/80 with three and three): a meeting table (v1.79.0) */
      found.forEach(t => { if (t.kind === 'desk' && t.meetLike && !t.ret) { t.kind = 'meeting'; t.seen = true; } });
      found.forEach(t => { if (t.kind !== 'desk' || !t.ret) return; const sd = Math.sign((t.ret.cx - t.cx) * -t.uy + (t.ret.cy - t.cy) * t.ux) || 1; t.sit = sd; t.seen = true; t.unsure = ''; });
      /* a box with no chair and no return that is shut in by walls on three sides or more is a niche (an electricity cabinet, a shaft, a store), not a desk */
      { const gd = gray.data, gw = gray.cols, gh = gray.rows, wallAt = (xa, ya, xb, yb, min = .45) => { let n = 0, k = 0; for (let y = Math.max(0, Math.round(ya)); y <= Math.min(gh - 1, Math.round(yb)); y++) for (let x = Math.max(0, Math.round(xa)); x <= Math.min(gw - 1, Math.round(xb)); x++) { n++; if (gd[y * gw + x] < 215) k++; } return n > 0 && k / n > min; };
        const a = .03 / mpp() * f, b2 = .11 / mpp() * f;
        /* thick solid walls (20 cm and more of fill) on three sides: the core of the building, a stair or a shelter. Nothing of ours stands there, whatever looks like a chair beside it */
        const b3 = .2 / mpp() * f;
        found = found.filter(t => { if (t.ret) return true; const x0 = t.x0 * f, x1 = t.x1 * f, y0 = t.y0 * f, y1 = t.y1 * f, mx = (x1 - x0) * .12, my = (y1 - y0) * .12;
          return [wallAt(x0 - b3, y0 + my, x0 - a, y1 - my, .75), wallAt(x1 + a, y0 + my, x1 + b3, y1 - my, .75), wallAt(x0 + mx, y0 - b3, x1 - mx, y0 - a, .75), wallAt(x0 + mx, y1 + a, x1 - mx, y1 + b3, .75)].filter(Boolean).length < 3; });
        found = found.filter(t => { if (t.kind !== 'desk' || t.seen || t.ret) return true; const x0 = t.x0 * f, x1 = t.x1 * f, y0 = t.y0 * f, y1 = t.y1 * f, mx = (x1 - x0) * .12, my = (y1 - y0) * .12;
          const sides = [wallAt(x0 - b2, y0 + my, x0 - a, y1 - my), wallAt(x1 + a, y0 + my, x1 + b2, y1 - my), wallAt(x0 + mx, y0 - b2, x1 - mx, y0 - a), wallAt(x0 + mx, y1 + a, x1 - mx, y1 + b2)].filter(Boolean).length;
          return sides < 3; }); }
      /* structure and services (v1.80.0): a box with one diagonal, filled with hatching or with a service word written in it is not a table when no chair is drawn at it and it has no return.
         With a chair or a return it stays, marked for a look */
      /* desk-sized boxes standing in a lattice like light fittings (v1.97.0): when a chair is drawn at half of them and more it is a training room, and they are desks as before */
      { const lm = found.filter(t => t.lum && t.kind === 'desk'); if (lm.length && lm.filter(t => t.seenRaw).length >= lm.length * .5) lm.forEach(t => { t.struct = ''; t.lum = false; t.st = t.st0 || 'ok'; t.why = t.why0 || ''; }); }
      found = found.filter(t => !t.struct || (t.kind === 'desk' ? (t.seenRaw || !!t.ret) : !!(t.chairs && t.chairs[0].length + t.chairs[1].length > 0)));
      /* when the drawing shows chairs at most of its desks, a table with no chair at all (and no return) is not furniture of ours: in doubt, leave it out (owner's rule).
         A drawing with no chairs anywhere keeps them, marked for a look */
      { const dk = found.filter(t => t.kind === 'desk');
        DET.chairsDrawn = dk.length >= 3 && dk.filter(t => t.seenRaw).length >= dk.length * .5;
        if (DET.chairsDrawn) found = found.filter(t => t.kind === 'desk' ? (t.seenRaw || t.ret) : !t.chairs || t.chairs[0].length + t.chairs[1].length > 0); }
      found.forEach(t => { if (t.kind === 'desk' && t.st === 'check' && /^מידה לא עגולה/.test(t.why || '') && t.seen) { t.st = 'ok'; t.why = ''; } });   /* a box drawn to scale at its own size, with its chairs: taken as drawn (v1.80.2) */
      found.forEach(t => { if (t.dine && t.kind === 'desk' && t.st === 'ok') { t.st = 'check'; t.why = t.dine; } });   /* v1.98.0 */
      found.forEach(t => { if (t.kind !== 'desk' || t.st !== 'ok') return; if (!t.seen) { t.st = 'check'; t.why = 'לא מצאתי כיסא ליד השולחן'; } else if (t.unsure) { t.st = 'check'; t.why = t.unsure; } }); }
    else found = findTables(cvm, gray, f, mpp()).map(t => ({ ...t, st: t.kind === 'desk' && !t.seen ? 'check' : 'ok', why: t.kind === 'desk' && !t.seen ? 'לא מצאתי כיסא ליד השולחן' : '' }));
    const deg = (x, y) => (Math.atan2(y, x) * 180 / Math.PI + 360) % 360, ch = JSON.parse(JSON.stringify(pdChair.product.defaults || {}));
    const chairAt = (x, y, rot) => ({ src: { product: 'tuli', name: 'כיסא טולי', state: ch, w: .62, d: .62 }, px: x, py: y, rot: (rot + 360) % 360, state: ch, swap: false, w: .62, d: .62 });
    const pdGuest = pdata['guest-chair'] = pdata['guest-chair'] || await prod('guest-chair'), gs = JSON.parse(JSON.stringify(pdGuest.product.defaults || {}));
    const guestAt = (x, y, rot) => ({ src: { product: 'guest-chair', name: 'כיסא אורח', state: gs, w: .5, d: .55 }, px: x, py: y, rot: (rot + 360) % 360, state: gs, swap: false, w: .5, d: .55 });
    /* two desks back to back along their long edge, a chair on each outer side: one shared workstation (owner's rule), unless the designer chose frameless booths */
    const podMode = DET.pod || 'none', pdBench = pdata['bench-desk'] = pdata['bench-desk'] || await prod('bench-desk');
    const pdC = pdata.counter = pdata.counter || await prod('counter');
    const pdMgr = pdata['manager-desk'] = pdata['manager-desk'] || await prod('manager-desk');
    found.forEach(t => { t.mate = null; t.skip = false; });
    /* a desk shorter than 115 cm counts only as a cell of a block of workstations (one facing it back to back); alone it is a cabinet, a printer or a bin (v1.79.0) */
    /* back to back: the rear edges meet (within 10 cm). Two cells of one slab (v1.88.0) may have the slab's cable trunking between them, up to 37 cm */
    const backs = (t, o) => { const g = Math.abs((o.cx - t.cx) * -t.uy + (o.cy - t.cy) * t.ux) * mpp() - t.S; return Math.abs(g) < .1 || (!!t.slab && t.slab === o.slab && g > 0 && g < .37); };
    const faces = t => found.some(o => o !== t && o.kind === 'desk' && !o.ret && o.ux === t.ux && Math.abs(o.L - t.L) < .05 && Math.abs(o.S - t.S) < .05
        && Math.abs((o.cx - t.cx) * t.ux + (o.cy - t.cy) * t.uy) * mpp() < .06 && backs(t, o));
    /* a desk standing end to end with another of the same depth (a row of an open space) */
    const besideOf = t => found.some(o => o !== t && o.kind === 'desk' && !o.ret && o.ux === t.ux && Math.abs(o.S - t.S) < .06 && Math.abs(((o.cx - t.cx) * -t.uy + (o.cy - t.cy) * t.ux) * mpp()) < .06 && Math.abs(Math.abs(((o.cx - t.cx) * t.ux + (o.cy - t.cy) * t.uy) * mpp()) - (o.L + t.L) / 2) < .1);
    found = found.filter(t => !(t.kind === 'desk' && t.L < 1.15 && !t.ret && !faces(t)));
    /* a booth (frameless ח) only in an open space: a desk alone in a room, by its glass wall, stays a desk (v1.79.0) */
    found.forEach(t => { t.open = t.kind === 'desk' && (faces(t) || besideOf(t)); });
    found.forEach(t => { if (t.kind !== 'desk' || t.mate || t.skip || t.ret) return;
      const m = found.find(o => o !== t && o.kind === 'desk' && !o.mate && !o.skip && !o.ret && o.ux === t.ux && Math.abs(o.L - t.L) < .05 && Math.abs(o.S - t.S) < .05
        && Math.abs((o.cx - t.cx) * t.ux + (o.cy - t.cy) * t.uy) * mpp() < .06 && backs(t, o));
      if (m) { t.mate = m; m.skip = true; } });
    /* pairs standing end to end in a row (a block of workstations): one bench for every two pairs, four people, the last pair alone (v1.79.0) */
    { const prs = found.filter(t => t.mate && !t.skip), mm = mpp();
      const mid = t => [(t.cx + t.mate.cx) / 2, (t.cy + t.mate.cy) / 2];
      const next = (a, b) => { if (a.ux !== b.ux || Math.abs(a.L - b.L) > .05 || Math.abs(a.S - b.S) > .05) return false; const [ax, ay] = mid(a), [bx, by] = mid(b), al = ((bx - ax) * a.ux + (by - ay) * a.uy) * mm, ac = ((bx - ax) * -a.uy + (by - ay) * a.ux) * mm; return Math.abs(ac) < .06 && Math.abs(Math.abs(al) - a.L) < .1; };
      const used = new Set();
      for (const t of prs) { if (used.has(t)) continue; const run = [t]; used.add(t); let grow = true;
        while (grow) { grow = false; for (const o of prs) if (!used.has(o) && run.some(r => next(r, o))) { run.push(o); used.add(o); grow = true; } }
        run.sort((a, z) => (mid(a)[0] - mid(z)[0]) * t.ux + (mid(a)[1] - mid(z)[1]) * t.uy);
        /* frameless chosen: the whole row is one frameless partition with cells on both sides (shape H), up to six modules each (owner's example, v1.79.0) */
        if (podMode === 'frameless') { for (let i = 0; i < run.length; i += 6) { const g = run.slice(i, i + 6); g[0].hrun = g; g.slice(1).forEach(q => { q.skip = true; }); } continue; }
        if (run.length < 2) continue;
        for (let i = 0; i < run.length; i += 2) { const g = run.slice(i, i + 2); if (g.length < 2) break; g[0].group = g; g[1].skip = true; } } }
    /* desks standing end to end with all the chairs on one side, closed along their front by one line (the counter's front panel): a reception counter for as many people (owner's rule, v1.79.0) */
    if (shapeC && shapeC.sh) { const mm = mpp(), dk = found.filter(t => t.kind === 'desk' && !t.mate && !t.skip && !t.ret && t.seen && t.sit);
      const nextTo = (a, b) => a.ux === b.ux && a.sit === b.sit && Math.abs(a.S - b.S) < .06 && Math.abs(((b.cx - a.cx) * -a.uy + (b.cy - a.cy) * a.ux) * mm) < .05 && Math.abs(Math.abs(((b.cx - a.cx) * a.ux + (b.cy - a.cy) * a.uy) * mm) - (a.L + b.L) / 2) < .08;
      const used = new Set();
      for (const t of dk) { if (used.has(t)) continue; const ch = [t]; used.add(t); let grow = true;
        while (grow) { grow = false; for (const o of dk) if (!used.has(o) && ch.some(c => nextTo(c, o))) { ch.push(o); used.add(o); grow = true; } }
        if (ch.length < 2) continue;
        const al = c => (c.cx * t.ux + c.cy * t.uy), lo = Math.min(...ch.map(c => al(c) - c.L / 2 / mm)), hi = Math.max(...ch.map(c => al(c) + c.L / 2 / mm)), len = (hi - lo) * mm;
        /* the front line: parallel, 1–25 cm out from the front edge (the side away from the chairs), along 90% of the row or more, and no wall running far past it */
        /* in the desks' own frame: along (al) and across (acr, + towards the chairs' side when sit > 0). A line's across coordinate is y for a row along x and −x for a row along y */
        const acr = t.cx * -t.uy + t.cy * t.ux, f0 = acr - t.sit * (t.S / 2) / mm, bk = acr + t.sit * (t.S / 2) / mm, list = t.ux ? shapeC.sh.hs : shapeC.sh.vs, perp = t.ux ? shapeC.sh.vs : shapeC.sh.hs;
        const ac = c => t.ux ? c : -c, rng = (a, b) => t.ux ? [a, b] : [-b, -a];
        /* the front panel: 1–12 cm out from the desks' front edge, along 90% of the row or more, no wall running far past it */
        const front = list.some(([c, a, b]) => { const off = (ac(c) - f0) * -t.sit * mm; if (off < .01 || off > .12) return false; const ov = (Math.min(b, hi) - Math.max(a, lo)) * mm; return ov >= len * .9 && (b - a) * mm <= len + 1.2; });
        /* and the counter's side panel: a line across one end of the row, 1–12 cm out, from the front panel back past the desks' rear edge. A row of desks facing a wall has neither */
        /* it runs on past the rear edge into the clerks' space by 15 cm and more: a closed box round a row of lab benches stops at their rear edge */
        const side = front && perp.some(([c, a, b]) => { const out = Math.max(lo - c, c - hi) * mm; if (out < .01 || out > .12) return false; const [r0, r1] = rng(a, b), g = .06 / mm, past = .15 / mm;
          if ((r1 - r0) * mm > t.S + 1.5) return false;   /* a room's wall along the end of the row is not a counter's side */
          return t.sit > 0 ? r0 <= f0 + g && r0 >= f0 - .25 / mm && r1 >= bk + past : r1 >= f0 - g && r1 <= f0 + .25 / mm && r0 <= bk - past; });
        if (!front || !side) continue;
        ch.sort((a, z) => al(a) - al(z)); ch[0].counter = { ch, len, mid: (lo + hi) / 2 }; ch.forEach(c => { c.open = false; }); ch.slice(1).forEach(c => { c.skip = true; }); } }
    /* a counter's shelf on a desk standing alone (v1.89.0): one line along the whole desk leaves a band of 20–42 cm on the side away from the chair, and no wall runs
       along that side. The desk stays a desk, only marked for a look, and only when the plan has two such desks at most: where every desk is drawn with that band it is
       the desks' style (a monitor shelf, a wide cable tray) */
    if (shapeC && shapeC.sh) { const ln = { hs: shapeC.sh.hs, vs: shapeC.sh.vs }, marks = [];
      found.forEach(t => { if (t.kind !== 'desk' || t.skip || t.x0 === undefined) return; const sh = counterShelf(ln, mpp(), t); if (!shelfCounter(t, sh)) return;
        if (inkBeside(gray, f, mpp(), t, sh.side) > .45) return;   /* the shelf side stands against a wall: a worktop along a wall, not a counter */
        marks.push([t, sh]); });
      if (marks.length <= 2) marks.forEach(([t, sh]) => { if (t.st !== 'ok') return; t.st = 'check'; t.why = `קו לאורך השולחן משאיר פס של ${Math.round(sh.depth * 100)} ס״מ בצד שמול הכיסא: אולי זה דלפק קבלה עם מדף עליון ולא שולחן עבודה`; }); }
    /* deeper than a metre with one single chair: neither a reception counter nor a meeting table. In doubt it is left out */
    found = found.filter(t => !(t.kind === 'meeting' && t.S > 1.0 && t.chairs && t.chairs[0].length + t.chairs[1].length === 1));
    /* a ramp: a box of meeting-table size with no chair, an arrow along it or its slope written in it (v1.66.0) */
    if (pr && shapeC) { const ln = { hs: shapeC.sh.hs, vs: shapeC.sh.vs, curves: shapeC.sh.curves, sl: shapeC.sh.sl };
      found = found.filter(t => !(t.kind === 'meeting' && t.x0 !== undefined && !(t.chairs && t.chairs[0].length + t.chairs[1].length) && isRamp(ln, mpp(), t, shapeC.sh.texts))); }
    const res = found.filter(t => !t.skip).map(t => {
      const nx = -t.uy, ny = t.ux, P = (a, d) => [t.cx + (t.ux * a + nx * d) / mpp(), t.cy + (t.uy * a + ny * d) / mpp()];
      if (t.hrun) { const ds = t.hrun.flatMap(q => [q, q.mate]), mx = ds.reduce((k, q) => k + q.cx, 0) / ds.length, my = ds.reduce((k, q) => k + q.cy, 0) / ds.length, n = t.hrun.length;
        /* the side panels as drawn: the screens across the row reach this far out from the spine on each side (owner: the partitions must sit on the drawing's lines, v1.80.3) */
        /* module width = the pitch of the cells as drawn (a desk and the screen between two desks), not the desk alone */
        const alOf = q => ((q.cx + q.mate.cx) / 2 * t.ux + (q.cy + q.mate.cy) / 2 * t.uy) * mpp(), als = t.hrun.map(alOf).sort((a, b) => a - b);
        const modW = n > 1 ? Math.round((als[n - 1] - als[0]) / (n - 1) * 100) : fitW(t.L * 100, [80, 100, 120, 140, 160, 180]);
        let sideD = 120; if (shapeC && shapeC.sh) { const mm = mpp(), al0 = mx * t.ux + my * t.uy, ac0 = mx * -t.uy + my * t.ux, half = n * t.L / 2 / mm + .1 / mm;
          /* lines across the row (perpendicular to the desks' length) that cross the spine inside the row: each end's distance from the spine is a side panel's reach */
          const list = t.ux ? shapeC.sh.vs : shapeC.sh.hs, reach = [];
          for (const [c, a, b] of list) { const al = c, [r0, r1] = t.ux ? [a, b] : [-b, -a]; if (Math.abs(al - al0) > half || !(r0 < ac0 && r1 > ac0)) continue;
            const e0 = (ac0 - r0) * mm, e1 = (r1 - ac0) * mm; if (Math.min(e0, e1) > t.S + .1 && Math.max(e0, e1) < 2) reach.push(e0, e1); }
          if (reach.length) { reach.sort((x, y) => x - y); sideD = Math.round(reach[Math.floor(reach.length / 2)] * 100); } }
        const st = sanitize(pdPod.product, pdPod.cat, { ...pdPod.product.defaults, shape: 'H', n, w: modW, d: sideD, top: 'yes', topd: snap(t.S * 100, [60, 70, 80]) });
        const W = n * st.w / 100, Dp = 2 * st.d / 100;
        /* the screens drawn round these desks are this partition: none of them is placed again on its own */
        if (pr && pr.parts) { const g = .1 / mpp(); pr.parts.forEach(q => { if (ds.some(d => d.x0 - g < q.x1 && q.x0 - g < d.x1 && d.y0 - g < q.y1 && q.y0 - g < d.y1)) q.used = true; }); }
        const items = [{ src: { product: 'partition-frameless', name: 'מחיצה פריימלס', state: st, w: W, d: Dp }, px: mx, py: my, rot: deg(t.ux, t.uy), state: st, swap: false, w: W, d: Dp }];
        /* the chair pulled in to the desk, inside its cell, not sticking out past the side panels */
        ds.forEach(q => { if (q.seen === false) return; const s2 = Math.sign((q.cx - mx) * -t.uy + (q.cy - my) * t.ux) || 1; items.push(chairAt(q.cx + nx * s2 * (q.S / 2 + .1) / mpp(), q.cy + ny * s2 * (q.S / 2 + .1) / mpp(), deg(t.ux, t.uy) + (s2 > 0 ? 180 : 0))); });
        return { s: 1, off: false, type: 'pod', st: 'ok', why: `${n * 2} עמדות בשורה אחת של מחיצה פריימלס, תאים משני הצדדים`, items }; }
      if (t.group) { const ds = t.group.flatMap(q => [q, q.mate]), mx = ds.reduce((k, q) => k + q.cx, 0) / ds.length, my = ds.reduce((k, q) => k + q.cy, 0) / ds.length;
        const W = t.L * 2, Dp = t.S * 2 + Math.max(0, Math.abs((t.mate.cx - t.cx) * -t.uy + (t.mate.cy - t.cy) * t.ux) * mpp() - t.S);
        const st = sanitize(pdBench.product, pdBench.cat, { ...pdBench.product.defaults, layout: 'bench', w: Math.round(W * 100), d: snap(Dp * 100, [118, 138]), scr: DET.pod === 'desk' });
        const items = [{ src: { product: 'bench-desk', name: 'עמדות עבודה משותפות', state: st, w: W, d: st.d / 100 }, px: mx, py: my, rot: deg(t.ux, t.uy), state: st, swap: false, w: W, d: st.d / 100 }];
        ds.forEach(q => { if (q.seen === false) return; const s2 = Math.sign((q.cx - mx) * -t.uy + (q.cy - my) * t.ux) || 1; items.push(chairAt(q.cx + nx * s2 * (q.S / 2 + .3) / mpp(), q.cy + ny * s2 * (q.S / 2 + .3) / mpp(), deg(t.ux, t.uy) + (s2 > 0 ? 180 : 0))); });
        return { s: 1, off: false, type: 'bench', st: ds.some(q => q.cell) ? 'check' : 'ok', why: ds.some(q => q.cell) ? 'שולחן משותף שנקרא ממשטח אחד ארוך שמחולק בקווים, בלי מלבן לכל עמדה: כדאי לוודא שאלה עמדות עבודה ואת המידה' : '', items }; }
      if (t.counter) { const c = t.counter, sgn = t.sit || 1, rot = (deg(t.ux, t.uy) + (sgn > 0 ? 180 : 0)) % 360, acr = t.cx * -t.uy + t.cy * t.ux;
        const st = sanitize(pdC.product, pdC.cat, { ...pdC.product.defaults, style: 'plain', w: Math.max(100, Math.min(500, Math.round(c.len * 10) * 10)) });
        const px = t.ux * c.mid + -t.uy * acr, py = t.uy * c.mid + t.ux * acr;
        const items = [{ src: { product: 'counter', name: 'דלפק קבלה', state: st, w: st.w / 100, d: t.S }, px, py, rot, state: st, swap: false, w: st.w / 100, d: t.S }];
        c.ch.forEach(q => { const [x, y] = [q.cx + nx * sgn * (q.S / 2 + .3) / mpp(), q.cy + ny * sgn * (q.S / 2 + .3) / mpp()]; items.push(chairAt(x, y, deg(t.ux, t.uy) + (sgn > 0 ? 180 : 0))); });
        return { s: 1, off: false, type: 'counter', st: 'ok', why: `דלפק קבלה ל-${c.ch.length} לפי השולחנות והקו שסוגר את החזית שלהם`, items }; }
      if (t.mate) { const m = t.mate, mx = (t.cx + m.cx) / 2, my = (t.cy + m.cy) / 2;
        const st = sanitize(pdBench.product, pdBench.cat, { ...pdBench.product.defaults, layout: 'pair', n: 2, w: Math.max(100, fitW(t.L * 100, [120, 140, 150, 160, 170, 180, 200])), d: snap(t.S * 200, [118, 138]), scr: DET.pod === 'desk' });
        const W = t.L, Dp = t.S * 2, items = [{ src: { product: 'bench-desk', name: 'עמדות עבודה משותפות', state: st, w: W, d: Dp }, px: mx, py: my, rot: deg(t.ux, t.uy), state: st, swap: false, w: W, d: Dp }];
        [t, m].forEach(q => { if (q.seen === false) return; const s2 = Math.sign((q.cx - mx) * -t.uy + (q.cy - my) * t.ux) || 1; items.push(chairAt(mx + nx * s2 * (t.S + .3) / mpp(), my + ny * s2 * (t.S + .3) / mpp(), deg(t.ux, t.uy) + (s2 > 0 ? 180 : 0))); });
        return { s: 1, off: false, type: 'bench', st: t.cell || m.cell ? 'check' : 'ok', why: t.cell || m.cell ? 'שולחן משותף שנקרא ממשטח אחד ארוך שמחולק בקווים, בלי מלבן לכל עמדה: כדאי לוודא שאלה עמדות עבודה ואת המידה' : '', items }; }
      /* a long table with a counter's shelf along one side and all its chairs on the other (v1.89.0): a reception counter for as many clerks, always marked for a look */
      if (t.kind === 'meeting' && t.shelfC) { const s = t.shelfC.sit, rot = (deg(t.ux, t.uy) + (s > 0 ? 180 : 0)) % 360, al = t.chairs[s > 0 ? 0 : 1];
        const st = sanitize(pdC.product, pdC.cat, { ...pdC.product.defaults, style: 'plain', w: Math.max(100, Math.min(500, Math.round(t.L * 10) * 10)) });
        const items = [{ src: { product: 'counter', name: 'דלפק קבלה', state: st, w: st.w / 100, d: t.S }, px: t.cx, py: t.cy, rot, state: st, swap: false, w: st.w / 100, d: t.S }];
        al.forEach(a => { const [x, y] = P(a, s * (t.S / 2 + .3)); items.push(chairAt(x, y, deg(t.ux, t.uy) + (s > 0 ? 180 : 0))); });
        return { s: 1, off: false, type: 'counter', st: 'check', why: `דלפק קבלה ל-${al.length}: כל הכיסאות בצד אחד, ולאורך הצד השני פס של ${Math.round(t.shelfC.depth * 100)} ס״מ (מדף עליון). כדאי לוודא שזה דלפק ולא שולחן עם מדף, ואת המידה`, items }; }
      /* a long table with one single chair, on one side only, is a reception counter and not a meeting table: nobody holds a meeting alone.
         The clerk sits where the chair is drawn, the front faces the other way */
      if (t.kind === 'meeting' && t.S <= 1.0 && t.chairs && t.chairs[0].length + t.chairs[1].length === 1) {
        const s = t.chairs[0].length ? 1 : -1, rot = (deg(t.ux, t.uy) + (s > 0 ? 180 : 0)) % 360;
        const st = sanitize(pdC.product, pdC.cat, { ...pdC.product.defaults, style: 'plain', w: Math.max(100, Math.min(500, Math.round(t.L * 10) * 10)) });
        const items = [{ src: { product: 'counter', name: 'דלפק קבלה', state: st, w: st.w / 100, d: .8 }, px: t.cx, py: t.cy, rot, state: st, swap: false, w: st.w / 100, d: .8 }];
        const [x, y] = P(t.chairs[0][0] !== undefined ? t.chairs[0][0] : t.chairs[1][0], s * (t.S / 2 + .3)); items.push(chairAt(x, y, deg(t.ux, t.uy) + (s > 0 ? 180 : 0)));
        return { s: 1, off: false, type: 'counter', st: t.st, why: t.why, items }; }
      if (t.kind === 'meeting') {
        const st = sanitize(pdMeet.product, pdMeet.cat, { ...pdMeet.product.defaults, shape: t.shape || 'rect', w: snap(t.L * 100, [240, 270, 300, 330, 360, 400, 440, 480, 520, 560, 600]), d: snap(t.S * 100, [90, 100, 110, 120, 130, 140, 150, 160]) });
        /* smaller than our smallest (240×90): the nearest we make, marked; the end that butts onto a desk stays where it is drawn (v1.79.0) */
        let mcx = t.cx, mcy = t.cy, mst = t.st, mwhy = t.why; const dL = st.w / 100 - t.L;
        if (dL > .1 || st.d / 100 - t.S > .08) { mst = 'check'; mwhy = `בשרטוט ${Math.round(t.L * 100)}/${Math.round(t.S * 100)}, הקטן שלנו ${st.w}×${st.d}`;
          const g = .1 / mpp(), end = k => found.some(o => o !== t && o.kind === 'desk' && o.x0 !== undefined && (() => { const ex = t.cx + k * t.ux * t.L / 2 / mpp(), ey = t.cy + k * t.uy * t.L / 2 / mpp(); return ex > o.x0 - g && ex < o.x1 + g && ey > o.y0 - g && ey < o.y1 + g; })());
          const k = end(-1) ? 1 : end(1) ? -1 : 0; mcx += k * t.ux * dL / 2 / mpp(); mcy += k * t.uy * dL / 2 / mpp(); }
        const items = [{ src: { product: 'meeting-table', name: 'שולחן ישיבות', state: st, w: st.w / 100, d: st.d / 100 }, px: mcx, py: mcy, rot: deg(t.ux, t.uy), state: st, swap: false, w: st.w / 100, d: st.d / 100 }];
        /* a chair where the drawing shows one; with no chairs drawn, one every 70 cm along both sides */
        if (t.chairs && (t.chairs[0].length || t.chairs[1].length)) t.chairs.forEach((al, k) => { const s = k ? -1 : 1; al.forEach(a => { const [x, y] = P(a, s * (t.S / 2 + .3)); items.push(chairAt(x, y, deg(t.ux, t.uy) + (s > 0 ? 180 : 0))); }); });
        else { const n = Math.max(1, Math.floor((t.L - .3) / .7)); for (let i = 0; i < n; i++) { const a = -t.L / 2 + .15 + (i + .5) * (t.L - .3) / n;
          [1, -1].forEach(s => { const [x, y] = P(a, s * (t.S / 2 + .3)); items.push(chairAt(x, y, deg(t.ux, t.uy) + (s > 0 ? 180 : 0))); }); } }
        return { s: 1, off: false, type: 'meeting', st: mst, why: mwhy, items };
      }
      const rot = (deg(t.ux, t.uy) + (t.sit < 0 ? 180 : 0)) % 360, s = t.sit || 1;
      /* the owner's rule for open spaces: a desk with frameless screens round it (behind it, or closing its ends) is one frameless partition in a ח shape,
         its worktop built in, open towards the chair. Width = the desk's length, side depth = the side screen's length (120 when none is drawn) */
      /* a desk closed by panels drawn round it (its back and both ends, each a second line 2–12 cm outside the desk's edge): a frameless station as drawn,
         whatever was answered about partitions (owner: "this is a frameless station", the shift managers' desks, v1.80.3). Side depth = how far the end panels reach */
      const enc = (() => { if (!shapeC || !shapeC.sh || t.mate || t.L < 1.1) return 0; const mm = mpp(), al0 = t.cx * t.ux + t.cy * t.uy, ac0 = t.cx * -t.uy + t.cy * t.ux, hl = t.L / 2 / mm, hs2 = t.S / 2 / mm;
        const par = t.ux ? shapeC.sh.hs : shapeC.sh.vs, per = t.ux ? shapeC.sh.vs : shapeC.sh.hs, acv = c => t.ux ? c : -c, rg = (a, b) => t.ux ? [a, b] : [-b, -a];
        const back = ac0 - s * hs2, front = ac0 + s * hs2;
        /* the panel's outer face: a line 2–12 cm behind the desk that wraps its ends, as long as the desk plus that offset at each end (±4 cm).
           A wall or a neighbour's edge behind a desk does not stop where the desk stops (yael's 183×70 shift desks: 7 cm, 197 cm) */
        const hasBack = par.some(([c, a, b]) => { const o = (back - acv(c)) * s * mm; if (o < .02 || o > .12) return false; const lo = (al0 - hl - a) * mm, hi = (b - al0 - hl) * mm; return Math.abs(lo - o) <= .04 && Math.abs(hi - o) <= .04; });
        let reach = []; const ends = [-1, 1].map(k => { const e = al0 + k * hl; return per.some(([c, a, b]) => { const o = (c - e) * k * mm; if (o < .02 || o > .12) return false; const [r0, r1] = rg(a, b), lo = Math.min(back, front), hi = Math.max(back, front);
          if (!(Math.min(r1, hi) - Math.max(r0, lo) >= t.S * .8 / mm)) return false; const rb = (s > 0 ? back - r0 : r1 - back) * mm, rf = (s > 0 ? r1 - back : back - r0) * mm; if (rb > .15 || rf < t.S + .1 || rf > t.S + .55) return false; reach.push((s > 0 ? r1 - back : back - r0) * mm); return true; }); });
        if (!hasBack || !ends[0] || !ends[1]) return 0; const d = Math.max(...reach); return Math.round(d * 100); })();
      const pod = enc ? { d: enc, enc: true } : podMode === 'frameless' ? podFor(t, pr, s) : null;
      if (pod) {
        const st = sanitize(pdPod.product, pdPod.cat, { ...pdPod.product.defaults, shape: 'U', n: 1, w: fitW(t.L * 100, [80, 100, 120, 140, 160, 180]), d: pod.d, h: 120, top: 'yes', topd: snap(t.S * 100, [60, 70, 80]) });
        const [qx, qy] = P(0, s * (pod.d / 100 / 2 - t.S / 2)), W = st.w / 100, Dp = st.d / 100;
        const items = [{ src: { product: 'partition-frameless', name: 'מחיצה פריימלס', state: st, w: W, d: Dp }, px: qx, py: qy, rot, state: st, swap: false, w: W, d: Dp }];
        if (t.seen !== false) { const nw = Math.max(1, Math.min(4, (s > 0 ? t.na : t.nb) || 1, Math.floor(t.L / .6))); for (let i = 0; i < nw; i++) { const [cx1, cy1] = P(-t.L / 2 + (i + .5) * t.L / nw, s * (t.S / 2 + .1)); items.push(chairAt(cx1, cy1, rot + 180)); } }
        return { s: 1, off: false, type: 'pod', st: t.st, why: pod.enc ? 'עמדה סגורה במחיצות כפי שמצויר: מחיצה פריימלס בצורת ח' : t.why, items };
      }
      /* the return goes in under the desk: the top rides on the return's cabinet, a manager's desk (owner's rule). Its return is measured from the desk's far edge */
      /* "מנהל" written in or by the desk (the PDF may hold Hebrew reversed): a manager's desk (v1.79.0) */
      const lab = !!(shapeC && shapeC.sh && (shapeC.sh.texts || []).some(q => { const g = .15 / mpp(); if (q[0] < t.x0 - g || q[0] > t.x1 + g || q[1] < t.y0 - g || q[1] > t.y1 + g) return false; const w = String(q[2]).replace(/[^\u05d0-\u05ea]/g, ''); return /מנהל|להנמ/.test(w); }));
      /* a meeting table butting onto the desk (a T): the manager's desk with its meeting table (owner's markup, v1.79.0) */
      const tee = found.some(o => o !== t && o.kind === 'meeting' && !o.shelfC && o.x0 !== undefined && o.x0 < t.x1 + .08 / mpp() && t.x0 < o.x1 + .08 / mpp() && o.y0 < t.y1 + .08 / mpp() && t.y0 < o.y1 + .08 / mpp());
      const mgr = !!(t.ride && t.ret) || lab || tee, pdD = mgr ? pdMgr : pdDesk, pidD = mgr ? 'manager-desk' : 'office-desk', nmD = mgr ? 'שולחן מנהל' : 'שולחן עבודה';
      const pat = { ...pdD.product.defaults, ret: 'none', w: fitW(t.L * 100, [120, 140, 150, 160, 170, 180, 200, 220, 240]), d: snap(t.S * 100, [60, 70, 80, 90]) };
      /* the return: on the sitter's right when it lies toward the desk's local +x (the sitter faces the desk) */
      if (t.ret) { const along = ((t.ret.cx - t.cx) * t.ux + (t.ret.cy - t.cy) * t.uy) * (t.sit < 0 ? -1 : 1); Object.assign(pat, { layout: 'single', ret: along > 0 ? 'right' : 'left', rw: snap(t.ret.L * 100, [60, 70, 80, 90, 100, 110, 120, 140, 160]) }); if (mgr && t.ride) Object.assign(pat, { rtype: 'ride', rw: snap(((t.ret.out || t.ret.L) + t.S) * 100, [120, 140, 160, 180, 200]) }); else if (mgr) Object.assign(pat, { rtype: 'att' }); }
      else if (mgr) Object.assign(pat, { layout: 'single', ret: 'none' });
      const st = sanitize(pdD.product, pdD.cat, pat);
      const items = [{ src: { product: pidD, name: nmD, state: st, w: st.w / 100, d: st.d / 100 }, px: t.cx, py: t.cy, rot, state: st, swap: false, w: st.w / 100, d: st.d / 100, ret: t.ret ? { px: t.ret.cx, py: t.ret.cy, w: t.ret.L, d: t.ret.S, rot: deg(t.ret.ux, t.ret.uy) } : null }];
      if (t.seen !== false) { const nw = Math.max(1, Math.min(4, (s > 0 ? t.na : t.nb) || 1, Math.floor(t.L / .6)));   /* two chairs drawn along a desk for two (a shift managers' desk): two chairs (v1.80.2) */
        for (let i = 0; i < (t.guests ? 1 : nw); i++) { const [cx1, cy1] = P(t.guests ? 0 : -t.L / 2 + (i + .5) * t.L / nw, s * (t.S / 2 + .3)); items.push(chairAt(cx1, cy1, rot + 180)); } }
      if (t.guests) [-1, 1].forEach(k => { const [x, y] = P(k * t.L / 4, -s * (t.S / 2 + .34)); items.push(guestAt(x, y, rot)); });   /* guest chairs: on legs, never on castors (owner's rule) */
      return { s: 1, off: false, type: 'desk', st: t.st, why: t.why, items };
    });
    return res.concat(await roundCands(found, pr));
  }
  /* round tables (v1.79.0): a circle 50–160 cm across drawn in one path (or, v1.83.0, as a polygon of twelve short pieces and more), standing free (not inside a box: a basin, a drain, a lid), not on a table.
     Chairs round it (three and more) are plastic chairs, one per chair drawn (owner's rule); otherwise it is offered without chairs */
  async function roundCands(found, pr) {
    if (!shapeC || !shapeC.sh || !shapeC.sh.rounds) return [];
    const mm = mpp(), pd = pdata['round-table'] = pdata['round-table'] || await prod('round-table'), out = [];
    const boxes = shapeC.sh.rects.filter(r => Math.max(r.w, r.h) * mm < 3.2);
    const cv = (pr && pr.curves) || [];
    for (const [cx, cy, dpx] of shapeC.sh.rounds) { const d = dpx * mm, big = d > 1.6; if (d < .5 || d > 2.4) continue;   /* 160–240: a round conference table, only with five chairs and more round it (v1.83.0) */
      if (boxes.some(r => Math.abs(r.cx - cx) < r.w / 2 && Math.abs(r.cy - cy) < r.h / 2 && r.w * mm > d * .9)) continue;
      if (found.some(t => t.x0 !== undefined && cx > t.x0 && cx < t.x1 && cy > t.y0 && cy < t.y1)) continue;
      /* a round coffee table: a circle up to 120 cm standing before the open front of a sofa (v1.84.0) */
      if (d <= 1.2 && pr && pr.sofas && sofaFront(pr.sofas.filter(q => q.u), mm, { x0: cx - dpx / 2, x1: cx + dpx / 2, y0: cy - dpx / 2, y1: cy + dpx / 2 }, .15, .7)) continue;
      if (out.some(o => Math.hypot(o.cx - cx, o.cy - cy) * mm < d)) continue;
      /* chairs: groups of curved pieces in a ring round it, by angle */
      const ang = cv.filter(c => { const r = Math.hypot(c[0] - cx, c[1] - cy) * mm; return r > d / 2 + .03 && r < d / 2 + .7 && c[2] * mm < .7; }).map(c => Math.atan2(c[1] - cy, c[0] - cx)).sort((a, b) => a - b);
      let n = 0; for (let i = 0; i < ang.length; i++) { const g = i ? ang[i] - ang[i - 1] : ang[0] + 2 * Math.PI - ang[ang.length - 1]; if (g > (big ? .3 / (d / 2 + .35) : .45)) n++; }
      if (ang.length && !n) n = 1;
      if (big && n < 5) continue;
      /* a reference mark drawn as a circle (a grid bubble, a door number, a level or section mark) is not a round table (v1.90.0). Three chairs and more round it keep it a table */
      if (n < 3 && bubbleWhy(shapeC.sh, mm, cx, cy, dpx)) continue;
      const seats = n >= 3 ? Math.min(6, n) : 0, w = Math.max(60, Math.min(160, Math.round(d * 20) * 5));
      const st = sanitize(pd.product, pd.cat, { ...pd.product.defaults, w, d: w, chairs: !!seats, seats: seats || 4, chairk: 'cafe' });
      out.push({ cx, cy, c: { s: 1, off: false, type: 'round', st: big ? 'check' : 'ok', why: big ? `שולחן עגול גדול, קוטר ${Math.round(d * 100)} ס״מ בשרטוט: העגול הגדול שלנו ${w}` : '', items: [{ src: { product: 'round-table', name: 'שולחן עגול', state: st, w: w / 100, d: w / 100 }, px: cx, py: cy, rot: 0, state: st, swap: false, w: w / 100, d: w / 100 }] } }); }
    return out.map(o => o.c);
  }
  async function partCands(cvm) {
    {
      const pd = pdata['partition-thin'] = await prod('partition-thin'), f = Math.min(1, mpp() / .01);
      const c = document.createElement('canvas'); c.width = Math.round(D.iw * f); c.height = Math.round(D.ih * f); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const rgba = cvm.imread(c), roles = (D.colors || []).filter(x => x.role === 'part');
      let bars = D.colors ? roles.flatMap(x => findColorBars(cvm, rgba, f, mpp(), x.rgb)) : findColorBars(cvm, rgba, f, mpp());
      /* "the partitions are the coloured lines": every coloured bar that stands by a desk, whatever its colour (red, blue or another), and none in ordinary rooms without one */
      if ((DET.pod || '') === 'color') { const pr0 = await pdfRead(), ds = pr0 ? pr0.tables.filter(t => t.kind === 'desk').concat(pr0.rets) : [], cbs = (pr0 ? pr0.cabs : []).concat(DET.cabBoxes || []), g = .25 / mpp();
        const all = (D.colors && D.colors.length ? D.colors.flatMap(x => findColorBars(cvm, rgba, f, mpp(), x.rgb)) : findColorBars(cvm, rgba, f, mpp()));
        const nearOf = ds => b => ds.some(t => { const x0 = t.x0 !== undefined ? t.x0 : t.cx - (t.ux ? t.L : t.S) / 2 / mpp(), x1 = t.x1 !== undefined ? t.x1 : t.cx + (t.ux ? t.L : t.S) / 2 / mpp(), y0 = t.y0 !== undefined ? t.y0 : t.cy - (t.ux ? t.S : t.L) / 2 / mpp(), y1 = t.y1 !== undefined ? t.y1 : t.cy + (t.ux ? t.S : t.L) / 2 / mpp();
          const hl = b.len / 2 / mpp(), hz = b.rot % 180 === 0, bx0 = b.cx - (hz ? hl : 0), bx1 = b.cx + (hz ? hl : 0), by0 = b.cy - (hz ? 0 : hl), by1 = b.cy + (hz ? 0 : hl); return bx0 - g < x1 && x0 - g < bx1 && by0 - g < y1 && y0 - g < by1; });
        const uniq = all.filter((b, i, a) => !a.slice(0, i).some(o => Math.hypot(o.cx - b.cx, o.cy - b.cy) * mpp() < .15)), nearDesk = b => !ds.length || nearOf(ds)(b), okB = new Set(uniq.filter(nearDesk));
        /* beside a cabinet and no desk: taken as well, but only as "needs a look", and never a line that runs through the cabinet itself */
        const inCab = b => cbs.some(t => Math.abs((b.cx - t.cx) * t.ux + (b.cy - t.cy) * t.uy) * mpp() < t.L / 2 - .05 && Math.abs((b.cx - t.cx) * -t.uy + (b.cy - t.cy) * t.ux) * mpp() < t.S / 2 + .05);
        uniq.forEach(b => { if (!okB.has(b) && !inCab(b) && nearOf(cbs)(b)) { b.weak = true; okB.add(b); } });
        /* a partition run turns corners: a coloured bar whose end meets a bar already taken belongs to the same run, even with no desk right beside it */
        const box = b => { const hl = b.len / 2 / mpp(), hz = b.rot % 180 === 0; return [b.cx - (hz ? hl : 0), b.cy - (hz ? 0 : hl), b.cx + (hz ? hl : 0), b.cy + (hz ? 0 : hl)]; }, tg = .15 / mpp();
        const meets = (a, b) => { if (a.rot === b.rot) return false; const A = box(a), B = box(b); return A[0] - tg < B[2] && B[0] - tg < A[2] && A[1] - tg < B[3] && B[1] - tg < A[3]; };
        for (let grew = true; grew;) { grew = false; uniq.forEach(b => { if (!okB.has(b) && !inCab(b)) { const o = [...okB].find(o => meets(b, o)); if (o) { b.weak = o.weak; okB.add(b); grew = true; } } }); }
        bars = uniq.filter(b => okB.has(b)); }
      rgba.delete();
      const base = JSON.parse(JSON.stringify(pd.product.defaults || {}));
      /* frameless screens round the desks of an open space: thin double lines touching a desk */
      const pr = await pdfRead(), fl = [];
      const pm = DET.pod || 'none', pid = pm === 'alu' ? 'partition-thin' : 'partition-frameless', pnm = pm === 'alu' ? 'מחיצה דקה' : 'מחיצה פריימלס';
      if (pr && pr.parts.length && (pm === 'alu' || pm === 'frameless')) { const pf = pdata[pid] = pdata[pid] || await prod(pid), fb = { ...JSON.parse(JSON.stringify(pf.product.defaults || {})), ...(pm === 'alu' ? PART : {}) };
        /* a screen never stands between a desk and its chair */
        pr.parts.filter(q => !q.used && !(q.desks || []).some(d => d.sit && Math.sign(((q.cx - d.cx) * -d.uy + (q.cy - d.cy) * d.ux)) === d.sit) && (() => { const g = .08 / mpp(), nd = pr.tables.filter(d => d.kind === 'desk' && d.x0 - g < q.x1 && q.x0 - g < d.x1 && d.y0 - g < q.y1 && q.y0 - g < d.y1);
          /* a screen by a manager's desk, a reception counter or a desk alone in its room is the room's glass wall or the counter's panel, not a free screen (v1.79.0) */
          return !nd.length || nd.some(d => !(d.ret || d.wide || d.L > 1.85 || d.open === false)); })()).forEach(q => { const L = q.L * 100, best = [60, 80, 100, 120, 140, 160, 180].map(w => { const n = Math.max(1, Math.round(L / w)); return { w, n, e: Math.abs(n * w - L) - w / 1000 }; }).sort((a, z) => a.e - z.e)[0];
          /* a height written beside the screen (v1.78.0): taken when the product has it, otherwise the screen is marked for a look */
          const hw = q.hcm ? (pm === 'alu' ? [120, 150, 170].find(v => Math.abs(v - q.hcm) <= 5) || 0 : Math.max(60, Math.min(200, Math.round(q.hcm)))) : 0, hbad = !!q.hcm && !hw && q.st === 'ok';
          const st = sanitize(pf.product, pf.cat, { ...fb, shape: 'I', w: best.w, n: best.n, ...(hw ? { h: hw } : {}) }), w = best.n * best.w / 100;
          fl.push({ s: 1, off: false, type: 'partition', st: hbad ? 'check' : q.st, why: hbad ? `כתוב לידה גובה ${Math.round(q.hcm)} ס״מ: אין גובה כזה במחיצה הדקה` : q.why, items: [{ src: { product: pid, name: pnm, state: st, w, d: .04 }, px: q.cx, py: q.cy, rot: q.ux ? 0 : 90, state: st, swap: false, w, d: .04 }] }); }); }
      /* a coloured line with a door standing in it, or with a full height written beside it, is a room's wall: marked for a look, with the reason.
         A partial height written beside it (120, 150, 170) is taken instead of the 150 (v1.78.0) */
      if (pr) { const m0 = mpp(), g = .02 / m0; bars.forEach(b => { const hl = b.len / 2 / m0, hz = b.rot % 180 === 0; Object.assign(b, { x0: b.cx - (hz ? hl : g), x1: b.cx + (hz ? hl : g), y0: b.cy - (hz ? g : hl), y1: b.cy + (hz ? g : hl) }); });
        partNotes(shapeC && shapeC.sh.texts, m0, bars, pr.cabs.concat(DET.cabBoxes || []), pr.tables);
        bars.forEach(b => { const dr = doorAt(pr.doors, m0, b), n = b.note; delete b.note;
          if (dr === 'in') b.room = 'עומדת בו דלת: זו כנראה מחיצת חדר עד התקרה ולא מחיצה של שולחן';
          else if (n && n.full) b.room = 'כתוב לידו גובה מלא: זו כנראה מחיצת חדר עד התקרה ולא מחיצה של שולחן';
          else if (dr === 'by') b.room = 'דלת נפתחת אל הקו הזה: אולי מחיצת חדר עד התקרה';
          if (n && n.h && !n.full) { const hv = [120, 150, 170].find(v => Math.abs(v - n.h) <= 5); if (hv) b.hcm = hv; else if (!b.room) b.room = `כתוב לידו גובה ${Math.round(n.h)} ס״מ: אין גובה כזה במחיצה הדקה`; } }); }
      return fl.concat(bars.map(b => { const L = b.len * 100, best = [80, 100, 120, 140, 160, 180].map(w => { const n = Math.max(1, Math.round(L / w)); return { w, n, e: Math.abs(n * w - L) - w / 1000 }; }).sort((a, z) => a.e - z.e)[0];
        const st = sanitize(pd.product, pd.cat, { ...base, ...PART, w: best.w, n: best.n, ...(b.hcm ? { h: b.hcm } : {}) }), w = best.n * best.w / 100;
        return { s: 1, off: false, type: 'partition', st: b.weak || b.room ? 'check' : 'ok', why: b.room || (b.weak ? 'קו צבעוני ליד ארון ולא ליד שולחן: כדאי לוודא שזו מחיצה' : ''), items: [{ src: { product: 'partition-thin', name: 'מחיצה דקה', state: st, w, d: .04 }, px: b.cx, py: b.cy, rot: b.rot, state: st, swap: false, w, d: .04 }] }; }));
    }
  }
  /* walls and facade, from the PDF's own lines */
  function detWalls() { detEnd(); if (!pdfBytes) { toast('קירות מזוהים רק מקובץ PDF'); return; } withCV('קורא את הקירות מה-PDF…', cvm => wallsRun(cvm, true)); }
  /* right after a PDF is read: confirm the scale (with a sample desk drawn to compare) and say what each colour means */
  async function setupCheck(textRatio) {
    let r = 0, why = '';
    try { const pdfjs = await import(PDFJS + 'pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs'; /* the drawing's own dimension numbers say the scale best; then the sizes of its desks */
      try { const sh = await pdfShapes(pdfjs, pdfBytes, pdfS || D.pdfS || 1); shapeC = { b: pdfBytes, sh }; r = scaleFromDims(sh, pdfS || D.pdfS || 1); if (r) why = 'לפי קווי המידה בשרטוט'; } catch (e) { console.warn(e); }
      if (!r) { r = scaleFromDesks(await pdfRects(pdfjs, pdfBytes)); if (r) why = 'לפי מידות השולחנות בשרטוט'; } } catch (e) { console.warn(e); }
    /* then the sheet's graphic scale, when a unit is written beside it (v1.91.0); then the scale written on the sheet */
    if (!r && shapeC && shapeC.b === pdfBytes) { try { r = scaleFromBar(shapeC.sh, pdfS || D.pdfS || 1); if (r) why = 'לפי קנה המידה הגרפי שמצויר בגיליון'; } catch (e) { console.warn(e); r = 0; } }
    if (!r && textRatio) { r = textRatio; why = ratioAll.length > 1 ? 'לפי הכיתוב בשרטוט; בגיליון כתובים כמה קני מידה: ' + ratioAll.map(v => '1:' + v).join(', ') : 'לפי הכיתוב בשרטוט'; }
    if (!r) { r = 50; why = 'ברירת מחדל, הנפוץ בתוכניות'; }
    const setR = v => { scaleSet(.0254 / 72 * D.ptpp * v, false, true); D.ratio = v; };
    setR(r); ghost = true; draw();
    const cols = drawingColors(img), roleN = { part: 'מחיצה', new: 'ריהוט חדש', none: 'לא חשוב' };
    D.colors = cols.map(c => ({ rgb: c.rgb, role: 'none' }));
    const sw = c => `rgb(${c.rgb.join(',')})`;
    const b = $('[data-a="detect"]').getBoundingClientRect(), s0 = stage.getBoundingClientRect();
    openPop(b.left - s0.left + b.width / 2, 0, `<h4>בדיקה קצרה לפני הזיהוי</h4>
      <small>זיהיתי קנה מידה <b>1:${r}</b> (${why}). במרכז השרטוט מצויר שולחן 160×80 לדוגמה: אם הוא בגודל של השולחנות בשרטוט, זה נכון.</small>
      <div class="mpl-chips">${[...new Set([20, 25, 50, 100, 200, r])].sort((a, z) => a - z).map(v => `<button type="button" class="mpl-chip${v === r ? ' on' : ''}" data-ratio="${v}">1:${v}</button>`).join('')}<button type="button" class="mpl-chip" data-ratio="m">מדידה ידנית</button></div>
      ${shapeC && shapeC.b === pdfBytes && shapeC.sh.noLines ? `<small class="mpl-note">בקובץ כמעט אין קווים, כנראה השרטוט שמור בו כתמונה. הזיהוי ייעשה מהתמונה בלבד, והוא פחות מדויק. אם אפשר, כדאי לבקש מהאדריכל PDF שיוצא ישירות מתוכנת השרטוט.</small>` : ''}
      ${shapeC && shapeC.b === pdfBytes && shapeC.sh.noText ? `<small class="mpl-note">לא נמצא כיתוב בקובץ, כנראה הוא מצויר כקווים. גבהים של ארונות ומחיצות, קנה מידה כתוב ומילים כמו ״פיר״ לא ייקראו מהשרטוט.</small>` : ''}
      ${cols.length ? `<small>מה מסמן כל צבע בשרטוט?</small>` + D.colors.map((c, i) => `<div class="mpl-crow"><span class="mpl-sw" style="background:${sw(c)}"></span><div class="mpl-chips">${Object.entries(roleN).map(([k, n]) => `<button type="button" class="mpl-chip${k === 'none' ? ' on' : ''}" data-crole="${i}:${k}">${n}</button>`).join('')}</div></div>`).join('') : ''}
      <button class="mpl-b mpl-pri" data-go="1">המשך לזיהוי</button>`);
    pop.onclick = e => {
      const t = e.target.closest('[data-ratio],[data-crole],[data-go]'); if (!t) return; e.stopPropagation();
      if (t.dataset.ratio) { if (t.dataset.ratio === 'm') { ghost = false; pop.onclick = null; closePop(); setMode('scale'); return; } setR(+t.dataset.ratio); pop.querySelectorAll('[data-ratio]').forEach(x => x.classList.toggle('on', x === t)); draw(); return; }
      if (t.dataset.crole) { const [i, k] = t.dataset.crole.split(':'); D.colors[+i].role = k; pop.querySelectorAll(`[data-crole^="${i}:"]`).forEach(x => x.classList.toggle('on', x === t)); return; }
      if (t.dataset.go) { ghost = false; pop.onclick = null; closePop(); dirty(); toast(`קנה מידה 1:${D.ratio}`); detAll(); }
    };
  }
  /* everything that needs no example: walls (from a PDF), X cabinets and coloured partitions, then one review */
  /* thin double lines round desks may be screens, but only the designer knows: ask before placing any (owner's rule) */
  async function detAll(ans) {
    if (needScale()) return;
    if (typeof ans === 'string') DET.pod = ans;
    else { DET.pod = ''; let pr = null; try { pr = await pdfRead(); } catch (e) { console.warn(e); }
      const hasCol = !!(D.colors && D.colors.length), nThin = pr && pr.parts ? pr.parts.length : 0;
      /* desks standing face to face: a desk-top screen may run between them */
      const dk = pr ? pr.tables.filter(t => t.kind === 'desk' && !t.ret) : [], nPair = dk.filter(t => dk.some(o => o !== t && o.ux === t.ux && Math.abs(o.L - t.L) < .05 && Math.abs(o.S - t.S) < .05 && Math.abs((o.cx - t.cx) * t.ux + (o.cy - t.cy) * t.uy) * mpp() < .06 && Math.abs(Math.abs((o.cx - t.cx) * -t.uy + (o.cy - t.cy) * t.ux) * mpp() - t.S) < .1)).length / 2;
      if (nThin || hasCol || nPair >= 1) {
        const b = $('[data-a="detect"]').getBoundingClientRect(), s0 = stage.getBoundingClientRect();
        openPop(b.left - s0.left + b.width / 2, 0, `<h4>יש מחיצות בשרטוט?</h4><small>בשרטוט לא כתוב במפורש איפה המחיצות, אז אני שואלת לפני שאני שמה.</small>
          <button class="mpl-opt" data-pod="none"><b>אין מחיצות</b><small>שולחנות בלבד. שניים גב אל גב הם עמדה משותפת</small></button>`
          + (nPair >= 1 ? `<button class="mpl-opt" data-pod="desk"><b>מחיצות אקוסטיות על השולחן</b><small>בין שולחנות שעומדים זה מול זה (${Math.round(nPair)} זוגות): מחיצה בגובה 40 ס״מ על מחזיקים</small></button>` : '')
          + (hasCol ? `<button class="mpl-opt" data-pod="color"><b>המחיצות מסומנות בצבע</b><small>מחיצת אלומיניום בכל קו צבעוני (אדום, כחול או אחר) שצמוד לשולחן</small></button>` : '')
          + (nThin ? `<button class="mpl-opt" data-pod="frameless"><b>מחיצות פריימלס סביב השולחנות</b><small>${nThin} קווים כפולים דקים: כל שולחן כזה הופך לעמדה בצורת ח</small></button>
          <button class="mpl-opt" data-pod="alu"><b>מחיצות אלומיניום בקווים הדקים</b><small>מחיצה דקה בכל אחד מ-${nThin} הקווים הכפולים שליד שולחנות</small></button>` : ''));
        pop.onclick = e => { const t = e.target.closest('[data-pod]'); if (!t) return; e.stopPropagation(); pop.onclick = null; closePop(); detAll(t.dataset.pod); };
        return; } }
    detEnd(); DET.kind = 'all';
    withCV('קורא את השרטוט…', async cvm => {
      if (pdfBytes) await wallsRun(cvm, false);
      detBarSet('<span class="mpl-spin"></span><span>מחפש ארונות ומחיצות…</span>'); await new Promise(r => setTimeout(r, 30));
      const tc0 = await tableCands(cvm), cc0 = await cabCands(cvm);
      /* cabinets found, also those seen only in the image: a coloured bar beside one is a partition as well */
      DET.cabBoxes = cc0.map(k => k.items[0]).map(i => { const hz = ((i.rot % 180) + 180) % 180 === 0; return { cx: i.px, cy: i.py, L: i.w, S: i.d, ux: hz ? 1 : 0, uy: hz ? 0 : 1 }; });
      DET.cand = [...tc0, ...cc0, ...await partCands(cvm)];
      /* only what stands inside the building: the title block's boxes and the legend are not furniture */
      const feet = D.walls ? (D.walls.feet || (D.walls.foot ? [D.walls.foot] : [])).filter(f => f && f.length > 2) : [];
      /* the building's bounds (each floor's, with a metre to spare): the title block and the legend lie outside them. The bounds, not the outline itself, since an outline read from lines can come out ragged */
      if (feet.length) { const mg = 1 / mpp(), bx = feet.map(fp => [Math.min(...fp.map(p => p[0])) - mg, Math.min(...fp.map(p => p[1])) - mg, Math.max(...fp.map(p => p[0])) + mg, Math.max(...fp.map(p => p[1])) + mg]);
        DET.cand = DET.cand.filter(c => bx.some(b => c.items[0].px > b[0] && c.items[0].px < b[2] && c.items[0].py > b[1] && c.items[0].py < b[3])); }
      /* nothing in the sheet's title block (the architect's details, scale, revisions) is furniture */
      { let prb = null; try { prb = await pdfRead(); } catch (e) {} const bs = prb && prb.bands || [];
        if (bs.length) DET.cand = DET.cand.filter(c => !bs.some(b => c.items[0].px > b[0] && c.items[0].px < b[2] && c.items[0].py > b[1] && c.items[0].py < b[3]));
        /* nothing of ours stands on a confirmed stair or its landing (v1.66.0) */
        const sz = prb && prb.stairs || []; if (sz.length) DET.cand = DET.cand.filter(c => !inStair(sz, c.items[0].px, c.items[0].py, .05 / mpp(), true)); }
      /* a sheet may hold several plans (flooring, ceiling, a legend) and furniture stands in one of them: the one drawn with chairs. What lies far from every chair
         (8 m), and is not joined to the furnished plan by a chain of finds 4 m apart, is in another drawing and is left out (owner's rule, sweeping) */
      { let prc = null; try { prc = await pdfRead(); } catch (e) {} const m = mpp(), P = DET.cand.map(c => [c.items[0].px, c.items[0].py]);
        /* a chair is drawn with curves of 12–60 cm (its seat, back and arms). A door's arc is larger, a letter drawn as an outline is smaller, and a floor's hatch is straight.
           One chair has several such curves, so six of them near a find are asked for, not one stray arc */
        const seats = ((prc && prc.curves) || []).filter(c => c[3] && c[2] * m >= .12 && c[2] * m < .6);
        if (seats.length >= 12) { const dist = (a, b) => Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]) * m;
          const keep = P.map(q => { let n = 0; for (const c of seats) if (Math.hypot(c[0] - q[0], c[1] - q[1]) * m <= 8 && ++n >= 6) return true; return false; });
          for (let ch = true; ch;) { ch = false; P.forEach((_, i) => { if (!keep[i] && P.some((__, j) => keep[j] && dist(i, j) <= 4)) { keep[i] = true; ch = true; } }); }
          DET.cand = DET.cand.filter((_, i) => keep[i]); } }
      /* the owner's rule: chairs are an option, off to begin with. The drawing's chairs still tell which way each desk faces */
      DET.chairs = false; DET.cand.forEach(c => { const isCh = i => /^(task-chair|tuli|guest-chair)$/.test(i.src.product); c.all = c.items; c.base = c.items.filter(i => !isCh(i)); if (c.base.length && c.base.length < c.all.length) c.items = c.base; else c.all = null; });
      DET.thr = 0; DET.show = 'all'; DET.stage = 'review'; detReviewBar(); draw();
    });
  }
  async function wallsRun(cvm, go3d) {
    {
      const pdfjs = await import(PDFJS + 'pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
      const L = await pdfLayers(pdfjs, pdfBytes, pdfS || D.pdfS || 1), toM = c => { const m = cvm.imread(c), g = new cvm.Mat(); cvm.cvtColor(m, g, cvm.COLOR_RGBA2GRAY); cvm.threshold(g, g, 60, 255, cvm.THRESH_BINARY); m.delete(); return g; };
      const pr0 = await pdfRead(), cu0 = ((pr0 && shapeC && shapeC.sh.curves) || []).filter(c => !inStair(pr0 && pr0.stairs, c[0], c[1], 0, true)), dr0 = cu0.filter(c => c[3] && c[2] * mpp() >= .55 && c[2] * mpp() <= 1.25),
        /* a door stands alone or as a pair; three arcs and more within 1.3 m are the chairs round a table */
        doors = dr0.filter(c => dr0.filter(o => o !== c && Math.hypot(o[0] - c[0], o[1] - c[1]) * mpp() < 1.3).length < 2);
      const heavy = toM(L.heavy), struct = toM(L.struct), ink = toM(L.ink), furn = pr0 ? [...pr0.tables, ...pr0.rets, ...pr0.cabs].filter(t => t.x0 !== undefined).map(t => [t.x0, t.y0, t.x1, t.y1]) : [], res = findWalls(cvm, heavy, struct, mpp(), ink, doors, furn); heavy.delete(); struct.delete(); ink.delete();
      /* a wall is what a door stands in: a piece of "wall" with no door leaf swinging beside it is furniture or a mark, and is left out (owner's rule).
         The doors are the large quarter-circle arcs of the drawing, 55–125 cm */
      { if (doors.length >= 2) { const dSeg = (px, py, a, b) => { const vx = b[0] - a[0], vy = b[1] - a[1], l2 = vx * vx + vy * vy || 1, t = Math.max(0, Math.min(1, ((px - a[0]) * vx + (py - a[1]) * vy) / l2)); return Math.hypot(px - a[0] - t * vx, py - a[1] - t * vy); };
          const near = poly => doors.some(d => { const lim = d[2] * .8 + .25 / mpp(); return [poly.o, ...poly.h].some(ring => ring.some((q, i) => dSeg(d[0], d[1], q, ring[(i + 1) % ring.length]) <= lim)); });
          const kept = res.walls.filter(near); if (kept.length) res.walls = kept; } }
      D.walls = res; D.look = { ...(D.look || {}), wallH: go3d ? 'full' : 'none' }; if (go3d && !D.look.floor) D.look.floor = 'oak';   /* found automatically: kept, but shown only when asked for in the render panel */
      detBarSet(''); buildArch(); dirty();
      if (!go3d) return;
      if (!res.walls.length && !res.glass.length) { toast('לא מצאתי קווי קירות בשרטוט'); return; }
      toast('הקירות נבנו. אפשר לשנות רצפה וקירות ב״קירות ורצפה״'); $('[data-v="3d"]').click(); cam.r = Math.max(D.iw, D.ih) * mpp() * 1.1; cam.tx = cam.tz = 0; cam.ph = .8;
    }
  }
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-dx],[data-dp],[data-lk]'); if (!b || !el.contains(b)) return;
    if (b.dataset.dp) { const r = DET.rect; closePop(); openCfg(b.dataset.dp, { px: r.x + r.w / 2, py: r.y + r.h / 2, detect: true }); return; }
    if (b.dataset.lk) { lookSet(b.dataset.lk, b.dataset.lv); return; }
    closePop();
    ({ all: detAll, sample: detSample, cabs: detCabs, parts: detParts, walls: detWalls, chair: detChair, find: detFind, place: () => detPlace(false), placeok: () => detPlace(true), chairs: () => { DET.chairs = !DET.chairs; DET.cand.forEach(c => { if (c.all) c.items = DET.chairs ? c.all : c.base; }); detReviewBar(); draw(); }, flt: () => { DET.show = DET.show === 'check' ? 'all' : 'check'; detReviewBar(); draw(); }, end: detEnd, shot: shoot3 })[b.dataset.dx]?.();
  });

  /* ---------------- the room: walls, glass facade, a real floor ---------------- */
  const arch = new THREE.Group(); scene.add(arch);
  const FLOORS = { plan: 'השרטוט', oak: 'אלון', walnut: 'אגוז', concrete: 'בטון אפור', tile: 'אריחים אפורים' };
  const WALLC = { white: ['לבן', 0xf2efe9], cream: ['שמנת', 0xe9e0cf], grey: ['אפור', 0xc9c8c4] };
  const texC = {};
  function floorTex(kind) {
    if (texC[kind]) return texC[kind];
    const N = 2048, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let span = 4.8;                                                        /* metres covered by one picture */
    if (kind === 'oak' || kind === 'walnut') {
      const tone = kind === 'oak' ? [198, 168, 128] : [112, 78, 54], rows = 24, rh = N / rows;          /* 20 cm planks, 1–2 m long */
      for (let r = 0; r < rows; r++) { let x = -rnd() * N * .25;
        while (x < N) { const len = N * (.25 + rnd() * .17), k = .92 + rnd() * .14, warm = rnd() * 6 - 3;
          const grd = g.createLinearGradient(0, r * rh, 0, r * rh + rh); const col = t => `rgb(${(tone[0] * k * t + warm) | 0},${(tone[1] * k * t) | 0},${(tone[2] * k * t - warm) | 0})`;
          grd.addColorStop(0, col(1.02)); grd.addColorStop(.5, col(.97)); grd.addColorStop(1, col(1.01)); g.fillStyle = grd; g.fillRect(x, r * rh, len, rh);
          for (let i = 0; i < 22; i++) { g.strokeStyle = `rgba(${kind === 'oak' ? '90,58,28' : '40,24,14'},${.025 + rnd() * .05})`; g.lineWidth = .6 + rnd() * 1.6; const yy = r * rh + rnd() * rh, a = rnd() * 4 - 2;
            g.beginPath(); g.moveTo(x, yy); g.bezierCurveTo(x + len * .3, yy + a, x + len * .65, yy - a, x + len, yy + a * .5); g.stroke(); }
          if (rnd() < .25) { g.fillStyle = `rgba(70,40,20,${.08 + rnd() * .1})`; g.beginPath(); g.ellipse(x + len * rnd(), r * rh + rh * (.3 + rnd() * .4), 6 + rnd() * 8, 3 + rnd() * 3, 0, 0, 7); g.fill(); }
          g.fillStyle = 'rgba(30,18,8,.2)'; g.fillRect(x, r * rh, 2, rh); x += len; }
        g.fillStyle = 'rgba(30,18,8,.16)'; g.fillRect(0, r * rh, N, 2); }
    } else if (kind === 'concrete') {
      g.fillStyle = '#b9b7b2'; g.fillRect(0, 0, N, N);
      for (let i = 0; i < 2600; i++) { const r = 20 + rnd() * 160, l = rnd() < .5 ? 255 : 60; const grd = g.createRadialGradient(0, 0, 0, 0, 0, r); grd.addColorStop(0, `rgba(${l},${l},${l},${.025 + rnd() * .03})`); grd.addColorStop(1, `rgba(${l},${l},${l},0)`);
        g.save(); g.translate(rnd() * N, rnd() * N); g.fillStyle = grd; g.fillRect(-r, -r, 2 * r, 2 * r); g.restore(); }
      for (let i = 0; i < 26000; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '255,255,255' : '40,40,40'},${.05 + rnd() * .08})`; g.fillRect(rnd() * N, rnd() * N, 1 + rnd() * 2, 1 + rnd() * 2); }
      span = 6;
    } else {                                                                /* 60 × 60 grey tiles */
      const n = 8, t = N / n; span = 4.8;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = .95 + rnd() * .08; g.fillStyle = `rgb(${(196 * k) | 0},${(195 * k) | 0},${(191 * k) | 0})`; g.fillRect(x * t, y * t, t, t);
        for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '255,255,255' : '60,60,60'},${.04 + rnd() * .05})`; g.fillRect(x * t + rnd() * t, y * t + rnd() * t, 2 + rnd() * 4, 2 + rnd() * 4); } }
      g.fillStyle = 'rgba(80,78,74,.55)'; for (let i = 0; i <= n; i++) { g.fillRect(i * t - 1.5, 0, 3, N); g.fillRect(0, i * t - 1.5, N, 3); }
    }
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.anisotropy = maxAniso; tx.userData.span = span;
    return (texC[kind] = tx);
  }
  /* the walls are see-through, so the furniture behind them stays in view (owner's rule) */
  const wallMat = new THREE.MeshStandardMaterial({ color: WALLC.white[1], roughness: .25, transparent: true, opacity: .34, depthWrite: false, side: THREE.DoubleSide }), capMat = new THREE.MeshStandardMaterial({ color: 0x8a857d, roughness: .5, transparent: true, opacity: .62, depthWrite: false });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xbcd6dd, roughness: .04, metalness: .1, transparent: true, opacity: .22, depthWrite: false }), frameMat = new THREE.MeshStandardMaterial({ color: 0x2f3033, roughness: .5, metalness: .45 });
  /* a finished floor: a clear coat over the wood or the tiles catches the light of the room */
  const floorMat = new THREE.MeshPhysicalMaterial({ roughness: .42, clearcoat: .5, clearcoatRoughness: .22, envMapIntensity: .95 });
  const FLOORFIN = { oak: [.4, .6, .2], walnut: [.38, .65, .18], concrete: [.5, .25, .4], tile: [.22, .8, .1] };
  function buildArch() {
    arch.children.slice().forEach(o => { arch.remove(o); o.traverse(q => q.geometry && q.geometry.dispose()); });
    const L = D.look || {}; if (!img) return;
    const m = mpp(), X = x => (x - D.iw / 2) * m, Z = y => (y - D.ih / 2) * m;
    let bb = [0, 0, D.iw, D.ih];
    if (D.walls && (D.walls.walls.length || D.walls.glass.length)) { const pts = [...D.walls.walls, ...D.walls.glass].flatMap(p => p.o); bb = [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))]; }
    const fk = L.floor || 'plan', bare = !(D.walls && D.walls.walls.length);
    plan.visible = fk === 'plan' || bare;                              /* no walls yet: the drawing's lines are printed onto the floor */
    const mul = fk !== 'plan' && bare; planMat.blending = mul ? THREE.CustomBlending : THREE.NormalBlending; planMat.blendSrc = THREE.DstColorFactor; planMat.blendDst = THREE.ZeroFactor; planMat.blendEquation = THREE.AddEquation; planMat.needsUpdate = true; plan.renderOrder = mul ? 3 : 0;   /* after the floor, so it has something to darken */
    if (fk !== 'plan') { const tx = floorTex(fk); tx.repeat.set(1 / tx.userData.span, 1 / tx.userData.span); floorMat.map = tx; { const fz = FLOORFIN[fk] || FLOORFIN.oak; floorMat.roughness = fz[0]; floorMat.clearcoat = fz[1]; floorMat.clearcoatRoughness = fz[2]; } floorMat.needsUpdate = true;
      const fs = D.walls ? (D.walls.feet || (D.walls.foot ? [D.walls.foot] : [])).filter(f => f && f.length > 2) : [];
      (fs.length ? fs : [[[bb[0], bb[1]], [bb[2], bb[1]], [bb[2], bb[3]], [bb[0], bb[3]]]]).forEach(fp => {
        const geo = new THREE.ShapeGeometry(new THREE.Shape(fp.map(([x, y]) => new THREE.Vector2(X(x), -Z(y))))); geo.rotateX(-Math.PI / 2);   /* uv = metres, so the texture keeps its real size */
        const fl = new THREE.Mesh(geo, floorMat); fl.position.y = -.014; fl.receiveShadow = true; arch.add(fl); }); }
    wallMat.color.setHex((WALLC[L.wallC] || WALLC.white)[1]);
    if (!D.walls || L.wallH === 'none') return;
    const H = L.wallH === 'low' ? 1.1 : 2.7;
    const ext = (poly, h, mats, y0 = 0) => { const sh = new THREE.Shape(poly.o.map(([x, y]) => new THREE.Vector2(X(x), -Z(y)))); poly.h.forEach(hp => sh.holes.push(new THREE.Path(hp.map(([x, y]) => new THREE.Vector2(X(x), -Z(y))))));
      const geo = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 1 }); geo.rotateX(-Math.PI / 2); const me = new THREE.Mesh(geo, mats); me.position.y = y0; me.castShadow = me.receiveShadow = true; arch.add(me); return me; };
    D.walls.walls.forEach(p => { const w = ext(p, H, [capMat, wallMat]); w.castShadow = false; w.renderOrder = 2; });
    D.walls.glass.forEach(p => { ext(p, .1, [frameMat, frameMat]); const gm = ext(p, H - .18, [glassMat, glassMat], .1); gm.castShadow = false; gm.renderOrder = 2; ext(p, .08, [frameMat, frameMat], H - .08); });
  }
  function lookMenu(btn) {
    if (view !== '3d') $('[data-v="3d"]').click();   /* first the view, since switching closes any open panel */
    const b = btn.getBoundingClientRect(), s0 = stage.getBoundingClientRect(), L = D.look || {}, on = (k, v, d) => (L[k] || d) === v ? ' on' : '';
    const row = (k, opts, d) => `<div class="mpl-chips">${Object.entries(opts).map(([v, n]) => `<button type="button" class="mpl-chip${on(k, v, d)}" data-lk="${k}" data-lv="${v}">${esc(Array.isArray(n) ? n[0] : n)}</button>`).join('')}</div>`;
    openPop(b.left - s0.left + b.width / 2, 0, `<h4>קירות ורצפה</h4><small>רצפה</small>${row('floor', FLOORS, 'plan')}
      ${D.walls ? `<small>קירות</small>${row('wallH', { full: 'גובה מלא', low: 'נמוכים', none: 'בלי' }, 'full')}<small>צבע הקירות</small>${row('wallC', WALLC, 'white')}` : '<small>קירות וחלונות: ״זיהוי מהשרטוט״ ← ״קירות וחזית זכוכית״ (מ-PDF)</small>'}
      <button class="mpl-b mpl-pri" data-dx="shot">צילום תמונה</button>`);
  }
  function lookSet(k, v) { D.look = { ...(D.look || {}), [k]: v }; buildArch(); dirty(); pop.querySelectorAll(`[data-lk="${k}"]`).forEach(b => b.classList.toggle('on', b.dataset.lv === v)); }
  /* a picture of the 3D view, twice the screen's sharpness, without the selection marks */
  function shoot3() {
    if (view !== '3d') $('[data-v="3d"]').click();
    requestAnimationFrame(() => {
      const pr = renderer.getPixelRatio(), sv = [selFrame.visible, knobG.visible]; selFrame.visible = knobG.visible = false;
      renderer.setPixelRatio(Math.min(3, pr * 2)); size3(); renderer.setPixelRatio(Math.min(3, pr * 2)); const w0 = stage.clientWidth, h0 = stage.clientHeight; renderer.setSize(w0, h0, false);
      scene.background = BG; renderer.render(scene, camera); const url = renderer.domElement.toDataURL('image/jpeg', .93);
      renderer.setPixelRatio(pr); renderer.setSize(w0, h0, false); [selFrame.visible, knobG.visible] = sv;
      const bin = atob(url.split(',')[1]), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); const href = URL.createObjectURL(new Blob([u8], { type: 'image/jpeg' })); setTimeout(() => URL.revokeObjectURL(href), 8000);
      const a = document.createElement('a'); a.href = href; a.download = 'תכנון-חלל-' + new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-') + '.jpg'; document.body.appendChild(a); a.click(); a.remove();
      toast('התמונה נשמרה בתיקיית ההורדות');
    });
  }

  if (NO3D) { const b3 = $('[data-v="3d"]'); b3.disabled = true; b3.title = 'תלת מימד לא זמין בדפדפן הזה. השרטוט, הזיהוי והרשימה עובדים כרגיל'; const bl = $('[data-a="look"]'); if (bl) bl.hidden = true; }
  /* test hook */
  el._mpl = { dbgShapes: () => shapeC && shapeC.sh, models: () => Object.keys(rt).length, view: (x, y, z) => { V.z = z; V.ox = stage.clientWidth / 2 - x * z; V.oy = stage.clientHeight / 2 - y * z; draw(); }, detAll, det: DET, pdfRead, detChair, shoot3, detRectSet: r => { DET.rect = r; }, detFind, detCabs, detParts, detWalls, detPlace, lookSet, buildArch, knob: () => { if (!knobG.visible) return null; const v = new THREE.Vector3(); knob.getWorldPosition(v); v.project(camera); const b = renderer.domElement.getBoundingClientRect(); return [b.left + (v.x + 1) / 2 * b.width, b.top + (1 - v.y) / 2 * b.height]; }, get data() { return D; }, loadFile, setScale: scaleSet, cam, place: (pid, px, py) => openCfg(pid, { px, py }), ok: okCfg, addState: (pid, state, px, py, extra = {}) => { const it = { id: uid(), n: ++D.seq, px, py, rot: 0, w: 0, d: 0, product: pid, name: (PRODUCTS.find(p => p[0] === pid) || [0, pid])[1], state, hash: '', sum: '', code: '', ...extra }; D.items.push(it); return build(it); } };

  idb.get('current').then(d => { if (d && (d.img || (d.items && d.items.length))) { const p0 = pdfBytes; loadProject(d).then(() => { if (D.pdfS && pdfBytes === p0) idb.get('pdf').then(b => { if (b && pdfBytes === p0) pdfBytes = b; }); }); } });
  draw();
}
boot();
