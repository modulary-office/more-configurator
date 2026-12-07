/* sign – a 3D-printed logo sign for indoors (a business logo, a house or entrance sign), with or without a light inside.
   The customer uploads a logo (PNG, JPG, SVG, WEBP). It stays in the browser: nothing is uploaded to a server.
   Shapes: outline – the sign is cut round the logo with a margin, as one body; letters – every separate part of the logo is its own body
   (printed one by one, for sizes larger than the printer's bed); rect / round / circle – a plate of a fixed shape with the logo on it.
   The picture on screen is drawn at one comfortable size whatever the real size; the dimension labels carry the real centimetres.
   Owner's facts: printer bed 350 × 325 × 320 mm; larger signs are printed in parts or letter by letter and priced by quote. */
import { makeSign, dropSign, sample, whenBrand, BG } from '../engine/logoart.js';
const BED = 35;                                   /* cm: the longest single piece */
const SHAPES = { outline: 'צמוד לצורת הלוגו', letters: 'כל אות בנפרד, בלי גב', rect: 'לוחית מלבנית', round: 'לוחית מעוגלת', circle: 'לוחית עגולה' };
const SIDES = { black: ['שחור', 0x151517], white: ['לבן', 0xf2f1ee], grey: ['אפור', 0x8a8c90], silver: ['כסוף', 0xb9c0c8] };
const FACES = { white: ['לבן', '#f4f3f0'], black: ['שחור', '#161618'] };
const LIGHTS = { none: 'בלי תאורה', warm: 'תאורה פנימית, לבן חם', cool: 'תאורה פנימית, לבן קר' };
const MOUNTS = { wall: 'תלייה על קיר', stand: 'עמידה על בסיס' };
const RELIEF = { flat: 'חלק: הלוגו שטוח על פני השלט', raised: 'בולט: חלקי הלוגו בולטים מהגב' };
const pick = (T, v, d) => (v in T ? v : d);
const files = () => (typeof window !== 'undefined' && window.__mrcfgFiles) || {};

export const sign = {
  ui(product, cat, S) {
    const sh = () => pick(SHAPES, S.shape, 'outline'), lit = () => pick(LIGHTS, S.light, 'none') !== 'none', size = () => Math.max(10, Math.min(150, +S.size || 30));
    const parts = () => size() > BED || sh() === 'letters';
    return {
      metrics: () => ({ w: size(), h: Math.round(size() * (sign._ratio || .4)), d: +S.depth || 3 }),
      outputs: () => ({ dimtag: `${size()} ס״מ בצלע הארוכה<small>${SHAPES[sh()]} · ${LIGHTS[pick(LIGHTS, S.light, 'none')]}</small>`, summary: `שלט לוגו ${size()} ס״מ · ${lit() ? 'מואר' : 'בלי תאורה'}` }),
      toast: k => [k === 'logo' ? 'הלוגו נטען. הוא נשאר במכשיר שלכם' : k === 'size' ? (size() > BED ? `מעל ${BED} ס״מ השלט מודפס בחלקים` : 'המידה עודכנה') : k === 'light' ? 'התאורה עודכנה' : 'השלט עודכן'],
      sectionValue: k => ({ logo: S.logo ? String(S.logo).split('|')[0] : 'לא הועלה', shape: SHAPES[sh()] + (sh() === 'letters' ? '' : ' · ' + (pick(RELIEF, S.relief, 'flat') === 'flat' ? 'חלק' : 'בולט')), size: `${size()} ס״מ`, light: LIGHTS[pick(LIGHTS, S.light, 'none')], bgx: '', finish: `${SIDES[pick(SIDES, S.side, 'black')][0]} · ${MOUNTS[pick(MOUNTS, S.mount, 'wall')]}` })[k] || '',
      code: () => `${product.codePrefix || 'SGN'}-${sh().toUpperCase().slice(0, 3)}-${size()}-D${+S.depth || 3}-${lit() ? pick(LIGHTS, S.light, 'none').toUpperCase() : 'NL'}-${pick(SIDES, S.side, 'black').toUpperCase()}`,
      summary: () => [`שלט לוגו מודפס בתלת־ממד, ${SHAPES[sh()]}`, sh() === 'letters' ? 'בלי גב' : RELIEF[pick(RELIEF, S.relief, 'flat')] + (pick(RELIEF, S.relief, 'flat') === 'flat' ? ' (שכבת לוגו 0.5 מ״מ)' : ''), `צלע ארוכה ${size()} ס״מ, עומק ${+S.depth || 3} ס״מ`, LIGHTS[pick(LIGHTS, S.light, 'none')],
        `דופן ${SIDES[pick(SIDES, S.side, 'black')][0]}, רקע חזית ${FACES[pick(FACES, S.face, 'white')][0]}`, MOUNTS[pick(MOUNTS, S.mount, 'wall')],
        parts() ? (sh() === 'letters' ? 'כל אות מודפסת בנפרד' : `מעל ${BED} ס״מ: מודפס בחלקים`) : 'מודפס כיחידה אחת', S.logo ? `קובץ הלוגו: ${String(S.logo).split('|')[0]} (נשלח בוואטסאפ)` : 'הלוגו טרם הועלה']
    };
  },
  create({ THREE, scene, S }) {
    const G = new THREE.Group(), dims = new THREE.Group(); scene.add(G); scene.add(dims);
    let span = 1, box = { w: 1, h: .4, d: .1 }, lamp = null;
    const VIEW = 1.15;                                                                  /* metres on screen for the longest side */
    const build = () => {
      while (G.children.length) { const o = G.children[0]; G.remove(o); dropSign(o); }
      const img = files().logo || sample(), shp = pick(SHAPES, S.shape, 'outline'), size = Math.max(10, Math.min(150, +S.size || 30));
      const depthCm = Math.max(1, Math.min(10, +S.depth || 3)), lit = pick(LIGHTS, S.light, 'none') !== 'none', tone = pick(LIGHTS, S.light, 'none') === 'warm' ? 0xfff0d8 : 0xf0f6ff;
      const lift = pick(MOUNTS, S.mount, 'wall') === 'stand' ? .03 : lit ? .05 : .16;                /* a wall sign is shown a little off the floor */
      const g = makeSign(THREE, img, { shape: shp, long: VIEW, depth: depthCm / size * VIEW, side: SIDES[pick(SIDES, S.side, 'black')][1], metal: pick(SIDES, S.side, 'black') === 'silver' ? .5 : .05,
        face: FACES[pick(FACES, S.face, 'white')][1], lit, tone, relief: pick(RELIEF, S.relief, 'flat') === 'flat' ? .05 / size * VIEW : 0, bg: files().logo ? pick(BG, S.bg, 'auto') : 'keep' });
      g.position.y = lift; G.add(g); box = g.userData; span = VIEW; sign._ratio = Math.min(box.w, box.h) / Math.max(box.w, box.h); const dz = box.d;
      if (pick(MOUNTS, S.mount, 'wall') === 'stand') { const b = new THREE.Mesh(new THREE.BoxGeometry(box.w * .7, .03, Math.max(dz * 1.6, .12)), new THREE.MeshStandardMaterial({ color: SIDES[pick(SIDES, S.side, 'black')][1], roughness: .5 })); b.position.set(0, .015, 0); b.castShadow = b.receiveShadow = true; G.add(b); }
      /* a lit sign is shown in a dimmed room, as a light box is judged: the stage goes dark and the sign glows */
      { const r = typeof document !== 'undefined' && document.getElementById('mrcfg'); if (r) r.classList.toggle('mrc-night', lit); }
      if (lamp) { scene.remove(lamp); lamp = null; }
      /* the light must be felt: it spills on the floor in front of the sign, strongest at its foot and fading outwards, and a soft halo sits round the sign itself */
      if (lit) { const css = '#' + new THREE.Color(tone).getHexString(), mk = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
        const rgba = a => { const c = new THREE.Color(tone); return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`; }; void css;
        const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, map: mk(512, 512, (x, w, h) => {
          /* the brightest point is at the sign's foot; the light fades in every direction and is gone before the plane's edge, so no edge shows */
          x.translate(w / 2, h * .3); x.scale(1, 1.35); const g = x.createRadialGradient(0, 0, 0, 0, 0, h * .21); g.addColorStop(0, rgba(.7)); g.addColorStop(.3, rgba(.36)); g.addColorStop(.65, rgba(.1)); g.addColorStop(1, rgba(0)); x.fillStyle = g; x.fillRect(-w, -h, w * 2, h * 2); }) }));
        pool.rotation.x = -Math.PI / 2; { const pw = Math.max(box.w * 4.6, 3.2); pool.scale.set(pw, pw, 1); pool.position.set(0, .004, dz / 2 + pw * .2); } pool.renderOrder = 3; pool.userData.glow = true; G.add(pool);
        const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, map: mk(256, 256, (x, w, h) => {
          const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, rgba(.3)); g.addColorStop(.5, rgba(.1)); g.addColorStop(1, rgba(0)); x.fillStyle = g; x.fillRect(0, 0, w, h); }) }));
        halo.scale.set(box.w * 1.9, box.h * 2.6, 1); halo.position.set(0, lift + box.h / 2, -dz / 2 - .01); halo.renderOrder = 1; halo.userData.glow = true; G.add(halo); }
      /* no lamp in the scene: it lit the stage's own floor and showed that floor's edges; the pool and the halo carry the light instead */
    };
    build();
    whenBrand(() => { if (!files().logo) build(); });
    const cmW = () => { const s = Math.max(10, Math.min(150, +S.size || 30)); return box.w >= box.h ? [s, Math.round(s * box.h / box.w)] : [Math.round(s * box.w / box.h), s]; };
    return { build, update: build, tick: () => {}, explode: () => {}, isResizing: () => false, dimsGroup: dims,
      fitSpan: () => Math.max(box.w * 1.08, box.h * 1.5, .7), clampBox: () => ({ lx: box.w, lz: Math.max(.3, box.d * 2) }), targetY: () => .16 + box.h / 2, hero: { th: .42, ph: 1.42 },
      /* no points on the model here: on a sign they sit on the logo itself and hide it; every option is in the panel */
      hotspots: [], hotPts: () => ({}), hotOffset: () => 0,
      dimLabels: () => { const [a, b] = cmW(); return [[new THREE.Vector3(0, .1, box.d / 2 + .04), `${a} ס״מ`], [new THREE.Vector3(-box.w / 2 - .08, .16 + box.h / 2, 0), `${b} ס״מ`]]; },
      snapLine: () => { const [a, b] = cmW(); return `שלט לוגו ${a}×${b} ס״מ · ${LIGHTS[pick(LIGHTS, S.light, 'none')]}`; } };
  }
};
