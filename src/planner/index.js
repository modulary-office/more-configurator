/* MODULARY space planner – a first test.
   A customer's drawing (picture or PDF) lies on the floor at its real scale. Products are placed on it: each one goes through
   the regular configurator, then stands on the drawing in 2D (a top view rendered from its own 3D model) and in a 3D view of the whole space.
   Everything stays in this browser (IndexedDB) or in a project file the user saves – nothing is uploaded. */
import * as THREE from 'three';
import { bench } from '../families/bench.js';
import { cabinet } from '../families/cabinet.js';
import { desk } from '../families/desk.js';
import { lounge } from '../families/lounge.js';
import { sofa } from '../families/sofa.js';
import { partition } from '../families/partition.js';
import { meeting } from '../families/meeting.js';
import { metalshelf } from '../families/metalshelf.js';
import { pod } from '../families/pod.js';
import { controlsOf, sanitize, optionList } from '../engine/state.js';

const FAMILIES = { bench, cabinet, desk, lounge, sofa, partition, meeting, metalshelf, pod };
const ROOT = new URL('../', import.meta.url);
const PRODUCTS = [['office-desk', 'שולחן עבודה'], ['manager-desk', 'שולחן מנהל'], ['bench-desk', 'עמדות עבודה משותפות'], ['meeting-table', 'שולחן ישיבות'], ['cabinet-low', 'ארון נמוך'], ['cabinet-tall', 'ארון גבוה'], ['drawer-unit', 'יחידת מגירות'], ['kitchenette', 'מטבחון'], ['partition-thin', 'מחיצה דקה'], ['partition-thick', 'מחיצה עבה'], ['partition-frameless', 'מחיצה פריימלס'], ['partition-mobile', 'מחיצה ניידת']];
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
const pcache = {};
function prod(id) {
  return pcache[id] || (pcache[id] = (async () => {
    const product = await getJSON(`products/${id}.json`), cat = {};
    await Promise.all([...new Set(controlsOf(product).filter(c => c.catalog).map(c => c.catalog))].map(async n => { cat[n] = await getJSON(`catalogs/${n}.json`); }));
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
  const mpp = () => D.mpp || (D.iw ? 12 / D.iw : .01);      /* without a scale the drawing is taken as 12 m wide */

  const el = document.createElement('div'); el.className = 'mpl'; el.dir = 'rtl';
  el.innerHTML = `
  <header class="mpl-bar">
    <b class="mpl-logo">תכנון חלל<i>בטא</i></b>
    <button class="mpl-b" data-a="upload">העלאת שרטוט</button>
    <button class="mpl-b" data-a="scale" disabled>קנה מידה</button>
    <button class="mpl-b mpl-pri" data-a="add" disabled>+ הוספת פריט</button>
    <span class="mpl-sp"></span>
    <div class="mpl-seg"><button data-v="2d" class="on">שרטוט</button><button data-v="3d">תלת מימד</button></div>
    <a class="mpl-b" href="/" style="text-decoration:none">חזרה לאתר</a>
  </header>
  <div class="mpl-main">
    <div class="mpl-stage">
      <canvas class="mpl-2d"></canvas><div class="mpl-3d" hidden></div>
      <div class="mpl-empty"><b>מתחילים משרטוט</b><ol class="mpl-steps"><li>מעלים תמונה או PDF של תוכנית הקומה</li><li>מסמנים מידה אחת ידועה, כדי שהכול יהיה בקנה מידה אמיתי</li><li>לוחצים על מקום בשרטוט, בוחרים רהיט ומעצבים אותו</li><li>צופים בחלל בתלת מימד</li></ol><span>השרטוט נשאר בדפדפן שלכם בלבד ולא נשלח לשום מקום.</span><button class="mpl-b mpl-pri" data-a="upload">בחירת קובץ</button></div>
      <div class="mpl-zoom" hidden><button type="button" data-z="in" aria-label="הגדלה">+</button><button type="button" data-z="out" aria-label="הקטנה">−</button><button type="button" data-z="fit" aria-label="כל השרטוט">⤢</button></div><div class="mpl-hint"></div><div class="mpl-pop" hidden></div>
    </div>
    <aside class="mpl-side"><h3>פריטים בחלל</h3><div class="mpl-warn"></div><div class="mpl-list"></div>
      <div class="mpl-foot"><button class="mpl-b" data-a="copy">העתקת רשימה</button><button class="mpl-b" data-a="save" title="מוריד קובץ אחד עם השרטוט וכל הפריטים, כדי לפתוח את התכנון במחשב אחר או לשמור אותו בתיק הלקוח">שמירה כקובץ</button><button class="mpl-b" data-a="open" title="פותח תכנון שנשמר כקובץ">פתיחת קובץ</button><button class="mpl-b" data-a="new">תכנון חדש</button></div></aside>
  </div>
  <div class="mpl-cfg" hidden><div class="mpl-cfgbar"><b></b><span class="mpl-sp"></span><button class="mpl-b" data-a="cfg-cancel">ביטול</button><button class="mpl-b mpl-pri" data-a="cfg-ok">הצב בשרטוט</button></div><div class="mpl-cfgbody"></div></div>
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
  let saveT; function dirty() { clearTimeout(saveT); saveT = setTimeout(() => idb.set('current', D), 500); }

  /* ---------------- 3D scene (also renders the top views used in 2D) ---------------- */
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('.mpl-3d').appendChild(renderer.domElement);
  renderer.domElement.addEventListener('webglcontextlost', e => e.preventDefault());
  renderer.domElement.addEventListener('webglcontextrestored', () => { D.items.forEach(build); });
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const scene = new THREE.Scene(), BG = new THREE.Color(0xebe6dc);
  const camera = new THREE.PerspectiveCamera(32, 1, .1, 400);
  { const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene();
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
  }
  const place = it => { const r = rt[it.id]; if (!r) return; r.host.position.set((it.px - D.iw / 2) * mpp(), 0, (it.py - D.ih / 2) * mpp()); r.host.rotation.y = -rad(it.rot); if (it === sel) mark(); };

  function dispose(id) { const r = rt[id]; if (!r) return; scene.remove(r.host); r.host.traverse(o => { if (o.geometry) o.geometry.dispose(); }); delete rt[id]; }
  async function build(it) {
    try {
      const { product, cat, family } = await prod(it.product); pdata[it.product] = { product, cat, family };
      dispose(it.id);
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
    const c = document.createElement('canvas'); c.width = renderer.domElement.width; c.height = renderer.domElement.height; c.getContext('2d').drawImage(renderer.domElement, 0, 0); r.thumb = c;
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
      const h = ray.intersectObjects(hosts, true).find(x => { let o = x.object; while (o && !(o.userData && o.userData.aux)) o = o.parent; return !o && x.object.visible; });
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
    if (sc2.length) { cx.strokeStyle = '#d4380d'; cx.fillStyle = '#d4380d'; cx.lineWidth = 2; cx.beginPath(); sc2.forEach(([x, y], i) => { const X = V.ox + x * V.z, Y = V.oy + y * V.z; i ? cx.lineTo(X, Y) : cx.moveTo(X, Y); }); cx.stroke(); sc2.forEach(([x, y]) => { cx.beginPath(); cx.arc(V.ox + x * V.z, V.oy + y * V.z, 4, 0, 7); cx.fill(); }); }
  }
  function hit(x, y) {
    const k = V.z / mpp();
    for (let i = D.items.length - 1; i >= 0; i--) { const it = D.items[i], dx = x - (V.ox + it.px * V.z), dy = y - (V.oy + it.py * V.z), c = Math.cos(-rad(it.rot)), s = Math.sin(-rad(it.rot)), lx = dx * c - dy * s, ly = dx * s + dy * c, w2 = (it.w || 1.4) * k / 2, d2 = (it.d || .7) * k / 2;
      if (it === sel && Math.hypot(lx, ly + d2 + 32) < 12) return { it, rot: true };
      if (Math.abs(lx) <= w2 + 4 && Math.abs(ly) <= d2 + 4) return { it }; }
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
      if (mode === 'scale' || mode === 'add') { g = { t: 'pan', x, y, sx: x, sy: y, tap: true }; return; }
      const h = hit(x, y);
      if (h) { select(h.it, true); g = h.rot ? { t: 'rot', it: h.it } : { t: 'move', it: h.it, dx: h.it.px - toImg(x, y)[0], dy: h.it.py - toImg(x, y)[1] }; }
      else { select(null); g = { t: 'pan', x, y, sx: x, sy: y }; }
    });
    cv.addEventListener('pointermove', e => {
      if (!P.has(e.pointerId)) return; const [x, y] = loc(e); P.set(e.pointerId, [x, y]);
      if (pinch && P.size >= 2) { const t = two(); V.z = Math.max(.02, Math.min(40, pinch.z0 * t.d / pinch.d0)); V.ox = t.m[0] - pinch.im[0] * V.z; V.oy = t.m[1] - pinch.im[1] * V.z; drawSoon(); return; }
      if (!g) return;
      if (g.t === 'pan') { V.ox += x - g.x; V.oy += y - g.y; g.x = x; g.y = y; if (Math.hypot(x - g.sx, y - g.sy) > 8) g.moved = true; }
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
        return;
      }
      if (g && g.moved && g.it) { place(g.it); dirty(); } g = null;
    }));
    /* Safari's own page zoom would fight the pinch */
    ['gesturestart', 'gesturechange'].forEach(t => stage.addEventListener(t, e => e.preventDefault()));
    cv.addEventListener('wheel', e => { if (!img) return; e.preventDefault(); const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, [ix, iy] = toImg(x, y); V.z = Math.max(.02, Math.min(40, V.z * Math.exp(-e.deltaY * .0015))); V.ox = x - ix * V.z; V.oy = y - iy * V.z; closePop(); drawSoon(); }, { passive: false });
  }
  addEventListener('keydown', e => {
    if (!$('.mpl-cfg').hidden || /INPUT|TEXTAREA|SELECT/.test((e.target.tagName || ''))) return;
    if (e.key === 'Escape') { setMode(''); closePop(); return; }
    if (!sel) return; const st = (e.shiftKey ? .01 : .05) / mpp();
    if (e.key === 'Delete' || e.key === 'Backspace') { remove(sel); e.preventDefault(); }
    else if (e.key === 'r' || e.key === 'R' || e.key === 'ר') { sel.rot = (sel.rot + 90) % 360; }
    else if (e.key === 'ArrowLeft') sel.px -= st; else if (e.key === 'ArrowRight') sel.px += st; else if (e.key === 'ArrowUp') sel.py -= st; else if (e.key === 'ArrowDown') sel.py += st;
    else if ((e.ctrlKey || e.metaKey) && (e.key === 'd' || e.key === 'ג')) { e.preventDefault(); dup(sel); return; } else return;
    if (/^Arrow/.test(e.key)) e.preventDefault(); if (sel) place(sel); mark(); dirty(); draw();
  });

  /* ---------------- small dialogs ---------------- */
  function openPop(x, y, html) { pop.innerHTML = html; pop.hidden = false; const w = stage.clientWidth, h = stage.clientHeight; pop.style.left = Math.max(8, Math.min(w - pop.offsetWidth - 8, x - pop.offsetWidth / 2)) + 'px'; pop.style.top = Math.max(8, Math.min(h - pop.offsetHeight - 8, y + 14)) + 'px'; }
  function closePop() { pop.hidden = true; pop.innerHTML = ''; }
  function setMode(m) { mode = m; sc2 = []; cv.classList.toggle('add', m === 'add'); cv.classList.toggle('scale', m === 'scale'); $('[data-a="add"]').classList.toggle('on', m === 'add'); $('[data-a="scale"]').classList.toggle('on', m === 'scale');
    hint.textContent = m === 'add' ? 'לחץ על השרטוט במקום שבו יעמוד הפריט' : m === 'scale' ? 'לחץ על שתי נקודות בשרטוט שהמרחק ביניהן ידוע (למשל קצוות של קיר)' : ''; draw(); }
  function askScale(x, y) {
    hint.textContent = '';
    openPop(x, y, `<h4>מה המרחק האמיתי בין שתי הנקודות?</h4><div class="row"><input data-i="cm" inputmode="decimal" placeholder="350"><span>ס״מ</span><button class="mpl-b mpl-pri" data-a="scale-ok">אישור</button></div>${D.ptpp ? '<small>או לפי קנה המידה של הדף:</small><div class="row"><span>1:</span><input data-i="ratio" inputmode="numeric" placeholder="50"><button class="mpl-b" data-a="ratio-ok">אישור</button></div>' : ''}`);
    pop.querySelector('input').focus();
  }
  function scaleSet(v) { if (!(v > 0)) { toast('צריך מספר גדול מאפס'); return; } D.mpp = v; closePop(); setMode(''); D.items.forEach(place); planTo3D(); warn(); dirty(); draw(); toast(`קנה המידה נקבע: רוחב השרטוט ${(D.iw * D.mpp).toFixed(2)} מ׳`); }
  function pick(x, y, px, py) { openPop(x, y, '<h4>מה מציבים כאן?</h4><div class="mpl-grid">' + PRODUCTS.map(([id, n]) => `<button class="mpl-tile" data-p="${id}"><img src="${THUMBS}${id}.webp" alt="" loading="lazy" decoding="async"><span>${esc(n)}</span></button>`).join('') + '</div>'); pop.dataset.px = px; pop.dataset.py = py; }
  pop.addEventListener('keydown', e => { if (e.key === 'Enter') { const b = e.target.dataset.i === 'ratio' ? '[data-a="ratio-ok"]' : '[data-a="scale-ok"]'; pop.querySelector(b) && pop.querySelector(b).click(); } });

  /* ---------------- the regular configurator, opened for one item ---------------- */
  let ctx = null;
  async function openCfg(pid, c) {
    ctx = { ...c, product: pid }; const box = $('.mpl-cfg'), body = $('.mpl-cfgbody'); box.hidden = false;
    $('.mpl-cfgbar b').textContent = (PRODUCTS.find(p => p[0] === pid) || [0, ''])[1]; $('[data-a="cfg-ok"]').textContent = c.edit ? 'עדכון בשרטוט' : 'הצב בשרטוט';
    const hash = c.edit ? c.edit.hash : '';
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
    let it;
    if (ctx.edit) { it = ctx.edit; Object.assign(it, data); }
    else { it = { id: uid(), n: ++D.seq, px: ctx.px, py: ctx.py, rot: 0, w: 0, d: 0, ...data }; D.items.push(it); }
    closeCfg(); setMode(''); select(it); build(it); dirty(); focusOn(it); showView('3d');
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
      $('.mpl-empty').hidden = true; $('.mpl-zoom').hidden = false; $$('[data-a="scale"],[data-a="add"]').forEach(b => { b.disabled = false; }); fit(); planTo3D(); D.items.forEach(place); warn(); draw(); res(); }; im.onerror = () => { toast('לא הצלחתי לפתוח את התמונה'); res(); }; im.src = url; });
  }
  async function loadFile(f) {
    if (!f) return;
    try {
      let c = document.createElement('canvas'), ptpp = 0;
      if (/pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)) {
        hint.textContent = 'פותח את ה-PDF…';
        const pdfjs = await import(PDFJS + 'pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
        const doc = await pdfjs.getDocument({ data: await f.arrayBuffer() }).promise, page = await doc.getPage(1), v1 = page.getViewport({ scale: 1 }), s = Math.min(4, 3200 / Math.max(v1.width, v1.height)), vp = page.getViewport({ scale: s });
        c.width = Math.round(vp.width); c.height = Math.round(vp.height); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await page.render({ canvasContext: g, viewport: vp }).promise; ptpp = 1 / s;
        if (doc.numPages > 1) toast(`ב-PDF יש ${doc.numPages} עמודים. נפתח העמוד הראשון`);
      } else {
        const bmp = await createImageBitmap(f), s = Math.min(1, 3200 / Math.max(bmp.width, bmp.height)); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
      }
      hint.textContent = '';
      const keepPos = D.items.length && D.iw ? [c.width / D.iw, c.height / D.ih] : null; if (keepPos) D.items.forEach(it => { it.px *= keepPos[0]; it.py *= keepPos[1]; });
      await setPlan(c.toDataURL('image/jpeg', .9), c.width, c.height, ptpp, true); dirty(); setMode('scale');
    } catch (e) { console.error(e); hint.textContent = ''; toast('לא הצלחתי לפתוח את הקובץ'); }
  }
  async function loadProject(d) { if (!d || !Array.isArray(d.items)) { toast('זה לא קובץ פרויקט של תכנון חלל'); return; } Object.keys(rt).forEach(dispose); D = { v: 1, img: '', iw: 0, ih: 0, mpp: 0, ptpp: 0, seq: 0, ...d }; sel = null; if (D.img) await setPlan(D.img, D.iw, D.ih, D.ptpp, false); list(); for (const it of D.items) await build(it); }

  /* ---------------- buttons ---------------- */
  el.addEventListener('click', e => {
    const zb = e.target.closest('[data-z]');
    if (zb) { const f = zb.dataset.z;
      if (view === '3d') { if (f === 'fit') { cam.r = Math.max(D.iw, D.ih) * mpp() * 1.5 + 3; cam.tx = cam.tz = 0; } else cam.r = Math.max(1.5, Math.min(250, cam.r * (f === 'in' ? .8 : 1.25))); return; }
      if (f === 'fit') fit(); else { const k = f === 'in' ? 1.25 : .8, cx2 = stage.clientWidth / 2, cy2 = stage.clientHeight / 2, [ix, iy] = toImg(cx2, cy2); V.z = Math.max(.02, Math.min(40, V.z * k)); V.ox = cx2 - ix * V.z; V.oy = cy2 - iy * V.z; }
      draw(); return; }
    const t = e.target.closest('[data-a],[data-v],[data-p],[data-i]'); if (!t) return;
    if (t.dataset.v) { view = t.dataset.v; mark(); $$('[data-v]').forEach(b => b.classList.toggle('on', b === t)); cv.hidden = view !== '2d'; $('.mpl-3d').hidden = view !== '3d'; closePop(); setMode('');
      if (view === '3d') { size3(); if (!raf) raf = requestAnimationFrame(loop); hint.textContent = img ? 'גרירת פריט: הזזה · העיגול הצהוב: סיבוב הפריט · גרירה ברקע: סיבוב המבט · גלגלת: זום' : ''; } else draw(); return; }
    if (t.dataset.p) { const c = { px: +pop.dataset.px, py: +pop.dataset.py }; closePop(); openCfg(t.dataset.p, c); return; }
    const it = t.closest('.mpl-it') && D.items.find(i => i.id === t.closest('.mpl-it').dataset.id);
    if (it && t.dataset.i) { if (t.dataset.i === 'edit') openCfg(it.product, { edit: it }); else if (t.dataset.i === 'dup') dup(it); else if (t.dataset.i === 'mirror') { const o = dup(it); setState(o, { ret: it.state.ret === 'right' ? 'left' : 'right' }); } else if (t.dataset.i === 'del') remove(it); else { it.rot = (it.rot + 90) % 360; place(it); dirty(); draw(); } return; }
    switch (t.dataset.a) {
      case 'upload': $('[data-f="plan"]').click(); break;
      case 'scale': if (view !== '2d') $('[data-v="2d"]').click(); setMode(mode === 'scale' ? '' : 'scale'); break;
      case 'add': if (view !== '2d') $('[data-v="2d"]').click(); setMode(mode === 'add' ? '' : 'add'); break;
      case 'scale-ok': { const cm = parseFloat(pop.querySelector('[data-i="cm"]').value.replace(',', '.')), dpx = Math.hypot(sc2[1][0] - sc2[0][0], sc2[1][1] - sc2[0][1]); scaleSet(cm / 100 / dpx); break; }
      case 'ratio-ok': scaleSet(.0254 / 72 * D.ptpp * parseFloat(pop.querySelector('[data-i="ratio"]').value)); break;
      case 'cfg-ok': okCfg(); break;
      case 'cfg-cancel': closeCfg(); showView(view); break;
      case 'copy': { if (!D.items.length) { toast('אין עדיין פריטים'); break; } const tx = listText(); (navigator.clipboard ? navigator.clipboard.writeText(tx) : Promise.reject()).then(() => toast('הרשימה הועתקה'), () => { openPop(stage.clientWidth / 2, 60, `<h4>רשימת הפריטים</h4><textarea readonly style="width:320px;height:160px;font:inherit">${esc(tx)}</textarea>`); pop.querySelector('textarea').select(); }); break; }
      case 'save': { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(D)], { type: 'application/json' })); a.download = 'תכנון-חלל-' + new Date().toISOString().slice(0, 10) + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); break; }
      case 'open': $('[data-f="proj"]').click(); break;
      case 'new': if (!confirm('להתחיל תכנון חדש? התכנון הנוכחי יימחק מהדפדפן. כדאי לשמור אותו קודם כקובץ.')) break; setMode(''); closePop(); Object.keys(rt).forEach(dispose); D = { v: 1, img: '', iw: 0, ih: 0, mpp: 0, ptpp: 0, seq: 0, items: [] }; img = null; sel = null; plan.visible = false; $('.mpl-empty').hidden = false; $('.mpl-zoom').hidden = true; $$('[data-a="scale"],[data-a="add"]').forEach(b => { b.disabled = true; }); list(); warn(); draw(); idb.set('current', D); if (view === '3d') $('[data-v="2d"]').click(); break;
    }
  });
  $('.mpl-list').addEventListener('click', e => { const c = e.target.closest('.mpl-it'); if (c && !e.target.closest('button,select,label')) select(D.items.find(i => i.id === c.dataset.id)); });
  $('.mpl-list').addEventListener('change', e => { const q = e.target.closest('select[data-q]'); if (!q) return; const it = D.items.find(i => i.id === q.closest('.mpl-it').dataset.id); if (!it) return; let v; try { v = JSON.parse(q.value); } catch (er) { v = q.value; } sel = it; setState(it, { [q.dataset.q]: v }); });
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

  /* test hook */
  el._mpl = { knob: () => { if (!knobG.visible) return null; const v = new THREE.Vector3(); knob.getWorldPosition(v); v.project(camera); const b = renderer.domElement.getBoundingClientRect(); return [b.left + (v.x + 1) / 2 * b.width, b.top + (1 - v.y) / 2 * b.height]; }, get data() { return D; }, loadFile, setScale: scaleSet, cam, place: (pid, px, py) => openCfg(pid, { px, py }), ok: okCfg, addState: (pid, state, px, py, extra = {}) => { const it = { id: uid(), n: ++D.seq, px, py, rot: 0, w: 0, d: 0, product: pid, name: (PRODUCTS.find(p => p[0] === pid) || [0, pid])[1], state, hash: '', sum: '', code: '', ...extra }; D.items.push(it); return build(it); } };

  idb.get('current').then(d => { if (d && (d.img || (d.items && d.items.length))) loadProject(d); });
  draw();
}
boot();
