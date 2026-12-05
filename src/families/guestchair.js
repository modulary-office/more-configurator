/* guestchair – the visitor's chair: never on castors. Two models, from the owner's examples:
   shell – an upholstered armless shell with a tall back, on four slim splayed legs meeting under the seat;
   tub   – a rounded fabric tub with low arms, on a four-arm aluminium base with glides.
   Placed by the space planner wherever a drawing shows guest chairs facing a desk. */
const MODELS = { shell: 'כיסא אורח מרופד, 4 רגליים', tub: 'כורסת אורח עגולה, בסיס 4 זרועות' };
const COLORS = {
  cognac: { he: 'קאמל', hex: 0x9a5a2c, rough: .55 }, petrol: { he: 'כחול פטרול', hex: 0x3f6f78, rough: .55 },
  olive: { he: 'זית אפרפר', hex: 0x55524a, rough: .97 }, grey: { he: 'אפור', hex: 0x77787b, rough: .97 }, black: { he: 'שחור', hex: 0x232326, rough: .9 }
};
const FOR = { shell: ['cognac', 'petrol', 'black'], tub: ['olive', 'grey', 'black'] };
const modelOf = S => MODELS[S.model] ? S.model : 'shell';
const colorOf = S => { const m = modelOf(S); return FOR[m].includes(S.color) ? S.color : FOR[m][0]; };

export const guestchair = {
  ui(product, cat, S) {
    const m = () => modelOf(S), c = () => COLORS[colorOf(S)];
    return {
      metrics: () => (m() === 'tub' ? { w: 60, h: 79, d: 56 } : { w: 48, h: 86, d: 55 }),
      outputs: () => ({ dimtag: `כיסא אורח<small>${MODELS[m()]} · ${c().he}</small>`, summary: `כיסא אורח · ${c().he}` }),
      toast: k => [k === 'model' ? 'הדגם עודכן' : k === 'arms' ? 'הידיות עודכנו' : 'הריפוד עודכן'],
      sectionValue: k => ({ model: MODELS[m()], color: c().he })[k] || '',
      code: () => `${product.codePrefix || 'GC'}-${m().toUpperCase()}-${colorOf(S).toUpperCase()}`,
      summary: () => [MODELS[m()], `${m() === 'tub' ? 'ריפוד בד' : 'ריפוד דמוי עור'} ${c().he}`, m() === 'tub' ? 'בסיס 4 זרועות שחור עם רגליות' : '4 רגלי מתכת שחורות', 'בלי גלגלים']
    };
  },
  create({ THREE, scene, S }) {
    const G = new THREE.Group(); scene.add(G);
    const metal = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: .4, metalness: .6 });
    const glide = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: .8 });
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const me = new THREE.Mesh(geo, mat); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); me.castShadow = me.receiveShadow = true; G.add(me); return me; };
    /* a rod between two points */
    const rod = (a, b, r, mat) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), me = add(new THREE.CylinderGeometry(r, r, d.length(), 10), mat, 0, 0, 0);
      me.position.copy(A).add(B).multiplyScalar(.5); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return me; };
    /* a soft panel from an outline, bent round a vertical axis (k: how much the sides wrap forward) */
    const panel = (pts, t, k) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y));
      const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelThickness: .01, bevelSize: .01, bevelSegments: 3, curveSegments: 12 }); g.translate(0, 0, -t / 2);
      const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + k * p.getX(i) * p.getX(i)); g.computeVertexNormals(); return g; };
    const build = () => {
      while (G.children.length) G.remove(G.children[0]);
      const c = COLORS[colorOf(S)], cover = new THREE.MeshStandardMaterial({ color: c.hex, roughness: c.rough });
      if (modelOf(S) === 'tub') {
        /* tub: a bowl cut open at the front, low arms, a round seat cushion */
        const tub = new THREE.SphereGeometry(.31, 40, 20, Math.PI * .72, Math.PI * 1.56, Math.PI * .3, Math.PI * .28);
        const sh = add(tub, cover, 0, .5, -.02); sh.scale.set(1, 1.05, .95); sh.material.side = THREE.DoubleSide;
        const seat = add(new THREE.CylinderGeometry(.25, .23, .07, 36), cover, 0, .46, .02); seat.scale.set(1, 1, .95);
        add(new THREE.CylinderGeometry(.03, .035, .1, 16), metal, 0, .38, 0);
        add(new THREE.CylinderGeometry(.022, .022, .12, 12), new THREE.MeshStandardMaterial({ color: 0x9a9a9e, roughness: .3, metalness: .8 }), 0, .4, 0);
        for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, x = Math.sin(a) * .3, z = Math.cos(a) * .3;
          rod([0, .34, 0], [x, .035, z], .014, metal); add(new THREE.CylinderGeometry(.02, .022, .03, 12), glide, x, .015, z); }
      } else {
        /* shell: a seat that rises at the front and a tall back, wrapped a little at the sides */
        const seatPts = [[-.22, -.2], [.22, -.2], [.24, .12], [.2, .22], [-.2, .22], [-.24, .12]];
        add(panel(seatPts, .05, .5), cover, 0, .47, .03, -Math.PI / 2);
        const back = [[-.2, 0], [.2, 0], [.235, .36]]; for (let i = 1; i < 12; i++) { const a = i / 12 * Math.PI; back.push([Math.cos(a) * .235, .36 + Math.sin(a) * .07]); } back.push([-.235, .36]);   /* softly rounded on top */
        add(panel(back, .035, -.9), cover, 0, .49, -.2, -.14);
        add(new THREE.CylinderGeometry(.035, .035, .03, 14), metal, 0, .43, .02);
        for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, x = Math.sin(a) * .27, z = Math.cos(a) * .27 + .02;
          rod([0, .43, .02], [x, .01, z], .009, metal); add(new THREE.CylinderGeometry(.011, .011, .012, 10), glide, x, .006, z); }
      }
    };
    build();
    return { build, update: build, tick: () => {}, explode: () => {}, isResizing: () => false, dimsGroup: new THREE.Group(),
      fitSpan: () => 1, clampBox: () => ({ lx: .62, lz: .6 }), targetY: () => .45, hero: { th: .6, ph: 1.3 },
      hotspots: [['model', 'דגם'], ['color', 'ריפוד']], hotPts: () => ({ model: new THREE.Vector3(.2, .3, .2), color: new THREE.Vector3(0, .75, -.2) }), hotOffset: () => 0,
      dimLabels: () => [], snapLine: () => `כיסא אורח · ${COLORS[colorOf(S)].he}` };
  }
};
