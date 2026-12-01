import { easeBox } from '../engine/geo.js';
/* Family: pod – acoustic quiet rooms and phone booths (חדרי שקט).
   A shell of sandwich panels (walls, roof, floor) in one RAL colour, square as standard or with rounded corners, lined inside with
   acoustic felt; a framed glass front with a hinged glass door, a solid or glass back. Inside: a work surface and seating that
   depend on the size, lighting, ventilation and power. Everything is priced by quote.
   State: size ('s1' phone booth · 'w1' work pod · 'm2' two people · 'm4' four people) · w · d · h (cm) · corner ('square' | 'round')
   · ext (RAL) · cap ('black' | 'white' | 'same') · back ('solid' | 'glass') · hinge ('right' | 'left') · wheels
   · inner ('stand' | 'sit' | 'elec' | 'meet' | 'empty') · felt · acoustic ('std' | 'full') · shape ('rect' | 'curve' | 'round') · decor
   · light ('led' | 'video') · power ('basic' | 'plus' | 'data') · screen · door ('closed' | 'open' – a demonstration) */
import { topTexture, thumbTop, genWeave, fabThumb } from '../engine/textures.js';

const FALLBACK = { id: '', he: '', hex: '#3a3a3c' };
const byId = (arr, id) => (arr || []).find(x => x.id === id) || (arr || [])[0] || FALLBACK;
const SIZES = { s1: 'תא טלפון ליחיד', w1: 'חדר עבודה ליחיד', m2: 'חדר לשניים', m4: 'חדר ישיבות לארבעה' };
const INNER = { stand: 'מדף עמידה + שרפרף גבוה', sit: 'שולחן ישיבה + מושב מרופד', elec: 'שולחן חשמלי על רגל אחת', meet: 'שולחן מרכזי + ספסלים מרופדים', empty: 'ללא ריהוט פנימי' };
const SHAPES = { rect: 'ישרה', curve: 'ארגונומית קעורה', round: 'פינות מעוגלות' };
const POWER = { basic: 'שקע חשמל + USB', plus: '2 שקעים + USB-C + טעינה אלחוטית', data: '2 שקעים + USB-C + רשת + HDMI' };
const LIGHT = { led: 'תאורת LED בתקרה', video: 'תאורת LED בתקרה + פסי תאורה לשיחות וידאו' };
const CAP = { black: 'שחור', white: 'לבן', same: 'בצבע המעטפת' };
const lists = cat => { const items = n => (cat[n] && cat[n].items) || []; return { DEC: items('decors'), RAL: items('ral'), FAB: items('fabrics') }; };
const hasDesk = S => S.inner !== 'empty';

export const pod = {
  ui(product, cat, S) {
    const { DEC, RAL, FAB } = lists(cat);
    const felt = () => { const f = byId(FAB, S.felt); return [`בד ${f.he}`, f.hex]; };   /* the acoustic lining takes its shade from the MODULARY fabric fan, as the partitions do */
    const ral = () => byId(RAL, S.ext), dec = () => byId(DEC, S.decor), round = () => S.corner === 'round';
    const sizeTxt = () => `${S.w} × ${S.d} × ${S.h} ס״מ`;
    const shellTxt = () => `מעטפת RAL ${ral().id} · ${ral().he}, ${round() ? 'פינות מעוגלות' : 'פינות ישרות'}${!round() && S.cap !== 'same' ? `, גג ובסיס ${CAP[S.cap] || CAP.black}` : ''}`;
    const frontTxt = () => `חזית זכוכית אקוסטית עם דלת, ציר ${S.hinge === 'left' ? 'שמאל' : 'ימין'} · גב ${S.back === 'glass' ? 'זכוכית' : 'אטום'}${S.wheels ? ' · על גלגלים' : ''}`;
    const insideTxt = () => `${INNER[S.inner] || INNER.stand}${S.inner === 'meet' && S.etable ? ' (שולחן חשמלי מתכוונן על רגל אחת)' : ''} · ריפוד אקוסטי ${felt()[0]}${S.acoustic === 'full' ? ' · מחיצות אקוסטיות פנימיות לשקט מלא' : ''}`;
    const deskTxt = () => hasDesk(S) ? `פלטה ${SHAPES[S.shape] || SHAPES.rect}, ${dec().he}` : '';
    const techTxt = () => `${LIGHT[S.light] || LIGHT.led} · ${POWER[S.power] || POWER.basic} · אוורור שקט${S.screen ? ' · הכנה למסך' : ''}`;
    return {
      metrics: () => ({ w: S.w, d: S.d, h: S.h, areaM2: S.w * S.d / 1e4 }),
      outputs: () => ({ dimtag: `${sizeTxt()}<small>${SIZES[S.size] || ''} · ${round() ? 'פינות מעוגלות' : 'פינות ישרות'}</small>`, summary: `${SIZES[S.size] || ''} · ${sizeTxt()}` }),
      sectionValue: k => ({
        size: `${SIZES[S.size] || ''} · ${S.w}×${S.d}`,
        shell: `<i style="background:${ral().hex}"></i>RAL ${ral().id} · ${round() ? 'מעוגל' : 'ישר'}`,
        inside: `<i style="background-image:url(${fabThumb(felt()[1])})"></i>${(INNER[S.inner] || '').split(' + ')[0]}`,
        desk: hasDesk(S) ? `<i style="background-image:url(${thumbTop(dec())})"></i>${SHAPES[S.shape] || ''}` : 'ללא',
        tech: S.light === 'video' ? 'תאורת וידאו' : 'LED',
        demo: S.door === 'open' ? 'דלת פתוחה' : 'דלת סגורה'
      }[k]),
      toast: k => {
        if (k === 'ext') return [`צבע המעטפת: RAL ${ral().id} · ${ral().he}`, `background:${ral().hex}`];
        if (k === 'felt') return [`ריפוד אקוסטי: ${felt()[0]}`, `background:${felt()[1]}`];
        if (k === 'corner') return [round() ? 'פינות מעוגלות – בתוספת מחיר' : 'פינות ישרות – סטנדרט'];
        if (k === 'acoustic') return [S.acoustic === 'full' ? 'מחיצות אקוסטיות פנימיות לשקט מלא' : 'ריפוד לבד אקוסטי סטנדרטי'];
        if (k === 'etable') return [S.etable ? 'שולחן מרכזי חשמלי מתכוונן' : 'שולחן מרכזי בגובה קבוע'];
        if (['inner', 'shape', 'decor', 'decorFin'].includes(k)) return [deskTxt() || INNER.empty];
        if (['light', 'power', 'screen'].includes(k)) return [techTxt()];
        if (k === 'door') return [S.door === 'open' ? 'הדלת נפתחת' : 'הדלת נסגרת'];
        return [sizeTxt()];
      },
      code: () => [product.codePrefix || 'QP', String(S.size).toUpperCase(), `${S.w}x${S.d}x${S.h}`, round() ? 'RND' : 'SQ', 'R' + ral().id, !round() && S.cap !== 'same' ? 'C' + String(S.cap || 'black')[0].toUpperCase() : '', S.back === 'glass' ? 'GB' : 'SB', S.hinge === 'left' ? 'HL' : 'HR',
        String(S.inner).toUpperCase() + (S.inner === 'meet' && S.etable ? 'E' : ''), 'F' + String(byId(FAB, S.felt).code || S.felt).toUpperCase(), S.acoustic === 'full' ? 'AC2' : '', hasDesk(S) ? String(S.shape).toUpperCase() + '-' + String(dec().code || S.decor).toUpperCase() : '', S.light === 'video' ? 'LV' : 'L', 'P' + String(S.power)[0].toUpperCase(), S.screen ? 'SCR' : '', S.wheels ? 'WH' : ''].filter(Boolean).join('-'),
      summary: () => [`${product.name} – ${SIZES[S.size] || ''}`, `מידות חוץ ${sizeTxt()}`, shellTxt(), frontTxt(), insideTxt(), deskTxt(), techTxt()],
      parts: () => [
        { key: 'shell', title: 'מעטפת', head: SIZES[S.size] || '', chip: ral().hex, rows: [['מידות חוץ', sizeTxt()], ['צבע', `RAL ${ral().id} · ${ral().he}`], ['פינות', round() ? 'מעוגלות (תוספת)' : 'ישרות (סטנדרט)'], !round() ? ['גג ובסיס', CAP[S.cap] || CAP.black] : null, ['גב', S.back === 'glass' ? 'זכוכית' : 'אטום'], ['דלת', `זכוכית אקוסטית, ציר ${S.hinge === 'left' ? 'שמאל' : 'ימין'}`], ['בסיס', S.wheels ? 'גלגלים' : 'רגליות פילוס']].filter(Boolean) },
        { key: 'inside', title: 'פנים', head: felt()[0], chip: felt()[1], rows: [['ריהוט', INNER[S.inner] || ''], ['ריפוד אקוסטי', felt()[0]], S.inner === 'meet' ? ['שולחן מרכזי', S.etable ? 'חשמלי מתכוונן, רגל אחת' : 'גובה קבוע'] : null, ['שקט מלא', S.acoustic === 'full' ? 'כן – מחיצות אקוסטיות פנימיות' : 'לא']].filter(Boolean) },
        hasDesk(S) ? { key: 'desk', title: 'פלטה', head: dec().he, rows: [['צורה', SHAPES[S.shape] || ''], ['גוון', dec().he]] } : null,
        { key: 'tech', title: 'תאורה וחשמל', head: '', rows: [['תאורה', LIGHT[S.light] || LIGHT.led], ['חשמל', POWER[S.power] || POWER.basic], ['אוורור', 'מאווררים שקטים, כלול'], ['מסך', S.screen ? 'הכנה למסך על הקיר' : 'ללא']] }
      ].filter(Boolean)
    };
  },

  create({ THREE, scene, maxAniso, ao, S, cat, tweenColor, showDims }) {
    const { DEC, RAL, FAB } = lists(cat);
    const felt = () => { const f = byId(FAB, S.felt); return [`בד ${f.he}`, f.hex]; };
    const hexOf = id => byId(RAL, id).hex || '#3a3a3c';
    const std = (color, roughness = .6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: .7 });
    const weave = new THREE.CanvasTexture(genWeave(256)); weave.wrapS = weave.wrapT = THREE.RepeatWrapping; weave.colorSpace = THREE.SRGBColorSpace; weave.anisotropy = maxAniso;
    const fabric = () => new THREE.MeshPhysicalMaterial({ color: felt()[1], map: weave, roughness: .96, sheen: 1, sheenRoughness: .6, sheenColor: new THREE.Color(0xffffff).multiplyScalar(.28), envMapIntensity: .4 });
    const extMat = std(hexOf(S.ext), .55, .1), feltMat = fabric(), padMat = fabric(), gapMat = std(0x232325, 1), capMat = std(0x18181a, .7), trimMat = std(0x161618, .5, .4);
    const carpet = std(0x3a3b3d, 1), dark = std(0x1b1b1d, .6), steel = std(0xb9bcc0, .35, .85), white = std(0xeeeeec, .5);
    const glass = new THREE.MeshPhysicalMaterial({ color: 0xdfeaec, transparent: true, opacity: .16, roughness: .04, metalness: 0, depthWrite: false, side: THREE.DoubleSide });
    const glow = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3d6, emissiveIntensity: 1.6, roughness: .4 });
    const screenMat = new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: .2, metalness: .3 });
    const decMats = {};
    function decMat(id) {
      if (decMats[id]) return decMats[id];
      const tex = topTexture(THREE, byId(DEC, id), 512); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = maxAniso;
      return decMats[id] = new THREE.MeshStandardMaterial({ map: tex, roughness: .6, metalness: 0, envMapIntensity: .6 });
    }
    const mk = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };
    const box = (w, h, d, mat, x, y, z) => mk(easeBox(new THREE.BoxGeometry(w, h, d)), mat, x, y, z);
    /* upholstered pieces: softly rounded edges, and the weave laid at its real scale on every face */
    const pad = (w, h, d, mat, x, y, z, soft = .012) => { const g = easeBox(new THREE.BoxGeometry(w, h, d), Math.min(soft, w / 3, h / 3, d / 3)), p = g.attributes.position, nn = g.attributes.normal, uv = g.attributes.uv, T = .26;
      for (let i = 0; i < p.count; i++) { const ax = Math.abs(nn.getX(i)), ay = Math.abs(nn.getY(i)), az = Math.abs(nn.getZ(i));
        if (ax >= ay && ax >= az) uv.setXY(i, p.getZ(i) / T, p.getY(i) / T); else if (ay >= az) uv.setXY(i, p.getX(i) / T, p.getZ(i) / T); else uv.setXY(i, p.getX(i) / T, p.getY(i) / T); }
      return mk(g, mat, x, y, z); };
    const cyl = (r, h, mat, x, y, z, seg = 24) => mk(new THREE.CylinderGeometry(r, r, h, seg), mat, x, y, z);
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    /* rounded rectangle, centred on cx/cy, as a Shape or a hole */
    const rrect = (T, w, h, r, cx = 0, cy = 0) => { const x = cx - w / 2, y = cy - h / 2; r = Math.max(.001, Math.min(r, w / 2, h / 2));
      T.moveTo(x + r, y); T.lineTo(x + w - r, y); T.quadraticCurveTo(x + w, y, x + w, y + r); T.lineTo(x + w, y + h - r); T.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      T.lineTo(x + r, y + h); T.quadraticCurveTo(x, y + h, x, y + h - r); T.lineTo(x, y + r); T.quadraticCurveTo(x, y, x + r, y); return T; };
    const G = { shell: new THREE.Group(), inside: new THREE.Group(), front: new THREE.Group(), door: new THREE.Group(), dims: new THREE.Group() };
    Object.values(G).forEach(g => scene.add(g));
    const clear = g => { for (let i = g.children.length - 1; i >= 0; i--) { const o = g.children[i]; g.remove(o); o.traverse(c => c.geometry && c.geometry.dispose()); } };
    let hotPts = {}, dimLabels = [], cur = { W: 1, H: 2.25, D: 1 }, swing = 0, swingT = null, hingeX = 0, hingeS = 1;
    const applyDoor = () => { G.door.position.set(hingeX, 0, cur.D / 2 - .035); G.door.rotation.y = hingeS * swing * 1.75;   /* opens outwards */ };

    function build() {
      Object.values(G).forEach(clear); hotPts = {};
      const W = S.w / 100, D = S.d / 100, H = S.h / 100, round = S.corner === 'round', t = .075, y0 = .045, r = round ? .16 : .012;
      cur = { W, H, D };
      /* shell: a ring (walls, roof, floor) drawn in the front elevation and run through the depth */
      { const sp = rrect(new THREE.Shape(), W, H - y0, r, 0, y0 + (H - y0) / 2); sp.holes.push(rrect(new THREE.Path(), W - 2 * t, H - y0 - 2 * t, Math.max(.01, r - t * .7), 0, y0 + (H - y0) / 2));
        const g = new THREE.ExtrudeGeometry(sp, { depth: D, bevelEnabled: false, curveSegments: 14 }); g.translate(0, 0, -D / 2); G.shell.add(mk(g, extMat)); }
      if (!round && S.cap !== 'same') { const cm = S.cap === 'white' ? white : capMat;
        G.shell.add(box(W + .01, .096, D + .01, cm, 0, H - .042, 0)); G.shell.add(box(W + .01, .06, D + .01, cm, 0, y0 + .026, 0)); }   /* a little proud of the shell on every face, so the two never fight for the same surface */
      /* feet or castors, a vent on the roof */
      [-1, 1].forEach(sx => [-1, 1].forEach(sz => { const x = sx * (W / 2 - .12), z = sz * (D / 2 - .12);
        if (S.wheels) { G.shell.add(mk(new THREE.CylinderGeometry(.028, .028, .024, 18).rotateZ(Math.PI / 2), dark, x, .028, z)); } else G.shell.add(cyl(.024, y0, steel, x, y0 / 2, z, 16)); }));
      G.shell.add(box(.3, .03, .2, dark, 0, H + .02, -D * .1));
      const iw = W - 2 * t, ih = H - y0 - 2 * t, yf = y0 + t, yc = H - t;   /* clear inside: width, height, floor, ceiling */
      /* lining: carpet, felt on the side walls and the ceiling, light */
      const ft = .028, zb = -D / 2 + (S.back === 'glass' ? .05 : t), zfr = D / 2 - .07, il = zfr - zb, zc = (zfr + zb) / 2;
      G.inside.add(box(iw, .012, il, carpet, 0, yf + .006, zc));
      [-1, 1].forEach(sx => G.inside.add(pad(ft, ih - .02, il, feltMat, sx * (iw / 2 - ft / 2), yf + ih / 2, zc, .003)));
      G.inside.add(pad(iw - 2 * ft, ft, il, feltMat, 0, yc - ft / 2, zc, .003));
      G.inside.add(box(Math.min(.5, iw * .5), .012, .12, glow, 0, yc - ft - .006, zc + il * .12));
      if (S.acoustic === 'full') {   /* inner acoustic partitions: padded cushions stacked on the side walls (and the solid back), each a little apart so a shadow line shows between them */
        const n = Math.max(4, Math.round((ih - .1) / .36)), ph = (ih - .1) / n, gap = .014, pt = .05;
        [-1, 1].forEach(sx => { G.inside.add(box(.006, ih - .1, il - .04, gapMat, sx * (iw / 2 - ft - .003), yf + .05 + (ih - .1) / 2, zc));
          for (let i = 0; i < n; i++) G.inside.add(pad(pt, ph - gap, il - .05, padMat, sx * (iw / 2 - ft - pt / 2 - .004), yf + .05 + ph * (i + .5), zc, .016)); });
        if (S.back !== 'glass') { G.inside.add(box(iw - 2 * ft - .12, ih - .1, .006, gapMat, 0, yf + .05 + (ih - .1) / 2, zb + ft + .003));
          for (let i = 0; i < n; i++) G.inside.add(pad(iw - 2 * ft - .13, ph - gap, pt, padMat, 0, yf + .05 + ph * (i + .5), zb + ft + pt / 2 + .004, .016)); }
      }
      /* back: solid with felt, or glass in a frame */
      if (S.back === 'glass') { G.shell.add(box(iw, ih, .012, glass, 0, yf + ih / 2, -D / 2 + .03)); frame(G.shell, iw, ih, yf, -D / 2 + .03); }
      else { G.shell.add(box(iw + .02, ih + .02, .03, extMat, 0, yf + ih / 2, -D / 2 + .02)); G.inside.add(pad(iw - 2 * ft, ih - .02, ft, feltMat, 0, yf + ih / 2, zb + ft / 2, .003)); }
      /* front: frame, a fixed pane beside the door when the room is wide, the door on its hinge */
      const zf = D / 2 - .035, dw = Math.min(.86, iw - .04), fixW = iw - dw - .04, hs = S.hinge === 'left' ? -1 : 1;
      frame(G.front, iw, ih, yf, zf);
      /* a wide room (two people and up) has its door in the middle, with a fixed pane on each side; a narrow one has it at the hinge side */
      const mid = fixW > .7, doorCx = mid ? 0 : fixW > .15 ? hs * (iw / 2 - .02 - dw / 2) : 0;
      if (mid) [-1, 1].forEach(e => { const pw = (iw - dw) / 2 - .035; G.front.add(box(pw, ih - .04, .012, glass, e * (dw / 2 + .035 + pw / 2), yf + ih / 2, zf)); G.front.add(box(.035, ih, .05, trimMat, e * (dw / 2 + .0175), yf + ih / 2, zf)); });
      else if (fixW > .15) { const fx = -hs * (iw / 2 - fixW / 2); G.front.add(box(fixW, ih - .04, .012, glass, fx, yf + ih / 2, zf)); G.front.add(box(.035, ih, .05, trimMat, doorCx - hs * (dw / 2 + .0175), yf + ih / 2, zf)); }
      hingeS = hs; hingeX = doorCx + hs * dw / 2;
      { const dx = -hs * dw / 2, dh = ih - .03;   /* door, built around its hinge line */
        G.door.add(box(dw - .01, dh, .012, glass, dx, yf + ih / 2, 0));
        [[dw - .01, .03, dx, yf + .03], [dw - .01, .03, dx, yf + ih - .03]].forEach(([w, h, x, y]) => G.door.add(box(w, h, .03, trimMat, x, y, 0)));
        [-1, 1].forEach(e => G.door.add(box(.03, dh, .03, trimMat, dx + e * (dw / 2 - .02), yf + ih / 2, 0)));
        G.door.add(box(.022, .34, .022, trimMat, -hs * (dw - .08), yf + 1.02, .04)); [-1, 1].forEach(e => G.door.add(box(.016, .016, .04, trimMat, -hs * (dw - .08), yf + 1.02 + e * .14, .02)));
        [.25, .5, .78].forEach(k => G.door.add(box(.02, .09, .03, steel, 0, yf + ih * k, .005))); }
      applyDoor();
      /* furniture */
      const wallX = sx => sx * (iw / 2 - ft - (S.acoustic === 'full' ? .05 : 0));
      const top = (w, d, x, y, z, side) => {   /* a work top: w along the wall (z), d out from it; side = which wall it hangs on */
        const sp = new THREE.Shape(), rr = S.shape === 'round' ? Math.min(.09, d * .3) : .012;
        sp.moveTo(-w / 2, 0); sp.lineTo(w / 2, 0); sp.lineTo(w / 2, d - rr); sp.quadraticCurveTo(w / 2, d, w / 2 - rr, d);
        if (S.shape === 'curve') sp.quadraticCurveTo(0, d - Math.min(.14, d * .32), -w / 2 + rr, d); else sp.lineTo(-w / 2 + rr, d);
        sp.quadraticCurveTo(-w / 2, d, -w / 2, d - rr); sp.closePath();
        const g = new THREE.ExtrudeGeometry(sp, { depth: .025, bevelEnabled: false, curveSegments: 12 }); g.rotateX(-Math.PI / 2); g.rotateY(side > 0 ? Math.PI / 2 : -Math.PI / 2);
        { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getZ(i) / .9, p.getX(i) / .9); }
        const m = mk(g, decMat(S.decor), x, y, z); G.inside.add(m); hotPts.desk = V(x - side * d * .5, y + .04, z); };
      const sockets = (x, y, z, sx) => { const n = S.power === 'basic' ? 1 : 2; for (let i = 0; i < n; i++) G.inside.add(box(.012, .075, .12, dark, x - sx * .008, y, z + (i - (n - 1) / 2) * .16));
        if (S.power === 'data') G.inside.add(box(.012, .05, .09, steel, x - sx * .008, y - .1, z)); };
      const inner = S.inner;
      if (inner === 'meet') {   /* benches on both side walls, a table down the middle on one column */
        const bl = il - .16, sd = .46;
        [-1, 1].forEach(sx => { const x = wallX(sx) - sx * sd / 2; G.inside.add(pad(sd, .4, bl, padMat, x, yf + .2, zc, .03)); G.inside.add(pad(.11, .46, bl, padMat, wallX(sx) - sx * .055, yf + .66, zc, .03)); });
        const tw = Math.max(.45, Math.min(.75, iw - 2 * sd - .34)), tl = Math.min(bl - .2, 1.3), tz = zc - (bl - tl) / 2 + .02;
        const tg = easeBox(new THREE.BoxGeometry(tw, .025, tl)); { const p = tg.attributes.position, uv = tg.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getZ(i) / .9, p.getX(i) / .9); }
        G.inside.add(mk(tg, decMat(S.decor), 0, yf + .735, tz)); if (S.etable) { [[.092, 0], [.076, 1], [.06, 2]].forEach(([w, i]) => G.inside.add(box(w, .245, w, trimMat, 0, yf + .024 + .235 * (i + .5), tz))); G.inside.add(box(.05, .018, Math.min(tl - .2, .6), trimMat, 0, yf + .722, tz)); G.inside.add(box(Math.min(tw - .1, .4), .018, .05, trimMat, 0, yf + .722, tz)); G.inside.add(box(.02, .022, .11, dark, tw / 2 - .03, yf + .716, tz + tl / 2 - .12)); }
        else G.inside.add(box(.07, .72, .07, trimMat, 0, yf + .36, tz));
        G.inside.add(box(S.etable ? .5 : .42, .012, .5, trimMat, 0, yf + .018, tz));
        hotPts.desk = V(0, yf + .78, tz);
        if (S.power !== 'basic') G.inside.add(cyl(.045, .006, dark, 0, yf + .75, tz - tl * .25));
        sockets(wallX(-1), yf + .95, zc - bl * .3, -1);
      } else if (inner !== 'empty') {
        const side = -hs, wx = wallX(side), dl = Math.min(il - .1, 1.2), dd = Math.min(.5, Math.max(.34, iw * .42)), dz = zc - (il - dl) / 2 + .03;
        const dy = yf + (inner === 'stand' ? 1.05 : inner === 'elec' ? .9 : .74);
        const el = inner === 'elec', ex = wx - side * dd / 2;   /* the electric desk stands on its own column, with the top right up against the wall */
        top(dl, dd, wx, dy, dz, side);
        if (el) {   /* single electric column: a flat square foot plate, a three-stage square column, a cross bracket under the top with the control box, a keypad at the front edge */
          const hgt = dy - yf - .03, st = hgt / 3;
          G.inside.add(box(Math.min(.5, dd - .02), .012, .5, trimMat, ex, yf + .018, dz));
          [[.092, 0], [.076, 1], [.06, 2]].forEach(([w, i]) => G.inside.add(box(w, st + .01, w, trimMat, ex, yf + .024 + st * (i + .5), dz)));
          G.inside.add(box(.05, .018, Math.min(dl - .12, .62), trimMat, ex, dy - .01, dz)); G.inside.add(box(Math.min(dd - .08, .4), .018, .05, trimMat, ex, dy - .01, dz));
          G.inside.add(box(.14, .045, .1, dark, ex + side * .09, dy - .042, dz - .1)); G.inside.add(box(.02, .022, .11, dark, wx - side * (dd - .02), dy - .018, dz + dl * .3));
        } else [-1, 1].forEach(e => G.inside.add(box(.03, .1, .03, trimMat, wx - side * .05, dy - .05, dz + e * (dl / 2 - .1))));
        sockets(wx, (el ? yf + .74 : dy) + .2, dz, side);
        /* seat on the opposite wall */
        const ox = wallX(-side);
        if (inner === 'sit') { G.inside.add(pad(.44, .42, Math.min(.62, il - .3), padMat, ox + side * .22, yf + .21, zc - .04, .03)); G.inside.add(pad(.1, .5, Math.min(.62, il - .3), padMat, ox + side * .05, yf + .7, zc - .04, .03)); }
        else { const sx2 = ox + side * Math.min(.3, iw * .28), sh = inner === 'stand' ? .72 : .62;
          G.inside.add(cyl(.16, .05, padMat, sx2, yf + sh, zc)); G.inside.add(cyl(.02, sh - .04, steel, sx2, yf + sh / 2, zc, 12)); G.inside.add(cyl(.17, .014, trimMat, sx2, yf + .012, zc)); G.inside.add(mk(new THREE.TorusGeometry(.12, .008, 8, 24).rotateX(Math.PI / 2), steel, sx2, yf + .28, zc)); }
        if (S.light === 'video') [-1, 1].forEach(e => G.inside.add(box(.014, .5, .03, glow, wx - side * .012, dy + .62, dz + e * Math.min(.3, dl * .3))));
      }
      if (S.light === 'video' && (inner === 'meet' || inner === 'empty') && S.back !== 'glass') [-1, 1].forEach(e => G.inside.add(box(.03, .5, .014, glow, e * iw * .3, yf + 1.5, zb + ft + .008)));
      if (S.screen && S.back !== 'glass') { G.inside.add(box(Math.min(.8, iw * .6), Math.min(.46, iw * .34), .03, screenMat, 0, yf + 1.42, zb + ft + .02)); }
      hotPts.shell = V(W / 2, H * .62, D * .1); hotPts.inside = V(-iw * .3, yf + ih * .78, zc); hotPts.size = V(W / 2, H, D / 2); hotPts.tech = V(0, yc - .06, zc);
      ao.scale.set(W + .6, D + .6, 1); ao.position.z = 0;
      const m = new THREE.LineBasicMaterial({ color: 0x1c1c1a, transparent: true, opacity: .75 }), seg = (a, b) => G.dims.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), m));
      const zd = D / 2 + .2, xr = W / 2 + .2, y = .004, tk = .04;
      seg(V(-W / 2, y, zd), V(W / 2, y, zd)); seg(V(-W / 2, y, zd - tk), V(-W / 2, y, zd + tk)); seg(V(W / 2, y, zd - tk), V(W / 2, y, zd + tk));
      seg(V(xr, y, -D / 2), V(xr, y, D / 2)); seg(V(xr, 0, D / 2), V(xr, H, D / 2)); seg(V(xr - tk, H, D / 2), V(xr + tk, H, D / 2));
      dimLabels = [[V(0, y, zd), `${S.w} ס״מ`], [V(xr, y, 0), `${S.d} ס״מ`], [V(xr, H / 2, D / 2), `${S.h} ס״מ`]];
      G.dims.visible = showDims();
    }
    function frame(g, iw, ih, yf, z) { [-1, 1].forEach(e => g.add(box(.035, ih, .05, trimMat, e * (iw / 2 - .0175), yf + ih / 2, z))); [[yf + .0175], [yf + ih - .0175]].forEach(([y]) => g.add(box(iw, .035, .05, trimMat, 0, y, z))); }
    function update(k) {
      if (k === 'ext') { tweenColor(extMat, hexOf(S.ext), 350); return; }
      if (k === 'felt') { tweenColor(feltMat, felt()[1], 350); tweenColor(padMat, felt()[1], 350); return; }
      if (k === 'door') { swingT = { a: swing, b: S.door === 'open' ? 1 : 0, t: 0 }; return; }
      build();
    }
    function tick(dt, ease) { if (!swingT) return; swingT.t = Math.min(1, swingT.t + dt / 1.2); swing = swingT.a + (swingT.b - swingT.a) * ease(swingT.t); applyDoor(); if (swingT.t >= 1) { swingT = null; return 'settled'; } }
    swing = S.door === 'open' ? 1 : 0;
    return {
      build, update, tick, explode: ex => { G.front.position.z = .5 * ex; G.door.position.z = cur.D / 2 - .035 + .5 * ex; G.inside.position.y = 0; G.shell.position.z = -.25 * ex; },
      isResizing: () => false,
      dimsGroup: G.dims,
      fitSpan: () => Math.max(cur.W * 1.45, cur.H * 1.12, cur.D * 1.45, 1.6),
      clampBox: () => ({ lx: cur.W / 2 + .7, lz: cur.D / 2 + .9 }),
      minR: () => Math.hypot(cur.W, cur.D) / 2 + 1.5,
      targetY: () => cur.H * .5,
      hero: { th: .62, ph: 1.36 },
      hotspots: [['shell', 'מעטפת'], ['inside', 'פנים'], ['desk', 'פלטה'], ['tech', 'תאורה וחשמל'], ['size', 'מידות']],
      hotPts: () => hotPts,
      hotOffset: () => 0,
      dimLabels: () => dimLabels,
      snapLine: () => `${SIZES[S.size] || ''} · ${S.w}×${S.d}×${S.h} ס״מ · RAL ${byId(RAL, S.ext).id}`
    };
  }
};
