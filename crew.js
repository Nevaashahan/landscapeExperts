/* crew.js
   The man from Landscape Experts: a stylised 3D figure in a suit and a company t-shirt.
   He wears the full suit to meet people and go over the plan, and takes the jacket off for the hands-on work.
   Every pose is worked out from where his feet, hips and hands should be, so he can hold real tools.
   His shape comes from crew-model.js. To leave him out of the site, set CREW to false at the top of page.js. */
(function () {
  'use strict';
  const K = window.GardenKit, MODEL = window.CREW_MODEL;
  if (!K || !MODEL) return;
  const { T, TAU, clamp, lerp, ss, easeBack, rng, place, merge, rbox, limb, boulder, tex, tint } = K;
  /* the supplied logo, kept inside the file so it also works when the page is opened from a folder */
  const LOGO = 'data:image/png;base64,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';
  const SIZE = 1.12;
  /* first colour, second colour (blushes, the clear lower rim of the glasses), roughness; 2 marks hair, which gets fine strands */
  const LOOK = {
    SKIN: ['#c28a65', '#9d5b41', 0.56], LIP: ['#9a5c4d', 0, 0.45], MOUTH: ['#35110f', 0, 0.8], TEETH: ['#f8f4ec', '#cdbfb0', 0.25], EYE: ['#f3efe9', 0, 0.16], IRIS: ['#6a3f26', '#23130c', 0.12], PUPIL: ['#0b0706', 0, 0.1], GLINT: ['#ffffff', 0, 0.1], LASH: ['#1a1110', 0, 0.8],
    BROW: ['#120f0f', 0, 0.9], HAIR: ['#0b0a0b', 0, 2], FRAME: ['#222125', '#a3a1a1', 0.28], LENS: ['#ffffff', 0, 0.05], TEE: ['#f4f3ee', 0, 0.92], JACKET: ['#2b3759', 0, 0.84], TROUSER: ['#2b3759', 0, 0.84], BELT: ['#8a5731', 0, 0.5], BUCKLE: ['#c9ccd0', 0, 0.3],
    SHOE: ['#a66b3b', 0, 0.48], SOLE: ['#f3f1ea', 0, 0.75], LACE: ['#f3f1ea', 0, 0.85], SOCK: ['#1d2338', 0, 0.95], BUTTON: ['#141827', 0, 0.35], PIN: ['#62b046', 0, 0.3], WATCH: ['#15171b', 0, 0.22]
  };
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), DOWN = V(0, -1, 0);
  /* the skeleton as the model was sculpted: standing, arms held a little away from the body */
  const REST = { hips: V(0, 0.96, 0), chest: V(0, 1.01, 0), neck: V(0, 1.5, -0.005), shoulder: V(0.19, 1.445, -0.008), arm: V(0.669, -0.743, 0), leg: V(0.095, 0.94, 0), knee: V(0.1, 0.51, 0.006), ankle: V(0.104, 0.08, -0.004) };
  const UPPER = 0.29, FORE = 0.245, THIGH = REST.leg.distanceTo(REST.knee), SHIN = REST.knee.distanceTo(REST.ankle);
  const BONES = ['hips', 'chest', 'head', 'armL', 'armR', 'foreL', 'foreR', 'legL', 'legR', 'shinL', 'shinR', 'footL', 'footR'];

  /* ---------- unpacking ---------- */
  function inflate(src, size) {
    const out = new Uint8Array(size), LB = [], LX = [], DB = [], DX = []; let p = 0, buf = 0, n = 0, o = 0;
    for (let i = 0, b = 3; i < 28; i++) { LX[i] = i < 8 ? 0 : (i >> 2) - 1; LB[i] = b; b += 1 << LX[i]; } LB[28] = 258; LX[28] = 0;
    for (let i = 0, b = 1; i < 30; i++) { DX[i] = i < 4 ? 0 : (i >> 1) - 1; DB[i] = b; b += 1 << DX[i]; }
    const bits = k => { while (n < k) { buf |= src[p++] << n; n += 8; } const v = buf & ((1 << k) - 1); buf >>>= k; n -= k; return v; };
    const table = len => { const count = new Uint16Array(16), at = new Uint16Array(16), sym = new Uint16Array(len.length); len.forEach(l => { count[l]++; }); count[0] = 0; for (let i = 1; i < 16; i++) at[i] = at[i - 1] + count[i - 1]; len.forEach((l, i) => { if (l) sym[at[l]++] = i; }); return { count, sym }; };
    const read = ({ count, sym }) => { let code = 0, first = 0, index = 0; for (let l = 1; l < 16; l++) { code |= bits(1); const c = count[l]; if (code - c < first) return sym[index + code - first]; index += c; first = (first + c) << 1; code <<= 1; } throw new Error('model file is damaged'); };
    for (let last = 0; !last;) {
      last = bits(1); const type = bits(2); let L, D;
      if (type === 0) { buf = n = 0; const len = src[p] | src[p + 1] << 8; p += 4; out.set(src.subarray(p, p + len), o); p += len; o += len; continue; }
      if (type === 1) { L = table(Array.from({ length: 288 }, (_, i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8))); D = table(new Array(30).fill(5)); }
      else {
        const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, cl = new Array(19).fill(0), lens = []; for (let i = 0; i < nc; i++) cl[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][i]] = bits(3);
        const C = table(cl); while (lens.length < nl + nd) { const s = read(C); if (s < 16) lens.push(s); else { const v = s === 16 ? lens[lens.length - 1] : 0; for (let r = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); r--;) lens.push(v); } }
        L = table(lens.slice(0, nl)); D = table(lens.slice(nl));
      }
      for (let s; (s = read(L)) !== 256;) { if (s < 256) { out[o++] = s; continue; } const len = LB[s - 257] + bits(LX[s - 257]), d = read(D), from = DB[d] + bits(DX[d]); for (let i = 0; i < len; i++, o++) out[o] = out[o - from]; }
    }
    return out;
  }
  /* each corner of a triangle is either one already seen, or a new one stored as a small step from its neighbours */
  function unpack() {
    const raw = inflate(Uint8Array.from(atob(MODEL.data), c => c.charCodeAt(0)), MODEL.at.reduce((a, b) => a + b)), at = []; MODEL.at.reduce((s, n) => { at.push(s); return s + n; }, 0);
    const get = i => raw[at[i]++], step = () => { const z = raw[at[1]++] | raw[at[2]++] << 8; return z & 1 ? -(z + 1) / 2 : z / 2; }, out = {};
    for (const [name, nv, nt] of MODEL.parts) {
      const row = [], index = new Uint16Array(nt * 3); let last = [0, 0, 0, 128, 128, 0, 0, 0];
      for (let i = 0; i < nt * 3; i++) {
        let code = get(0); if (code === 255) code = get(0) | get(0) << 8;
        if (code) { index[i] = row.length - code; continue; }
        const c = i % 3, a = c ? row[index[i - c]] : last, b = c === 2 ? row[index[i - 1]] : a, r = [];
        for (let k = 0; k < 3; k++) r[k] = ((a[k] + b[k]) >> 1) + step(); for (let k = 3; k < 5; k++) r[k] = (((a[k] + b[k]) >> 1) + get(3)) & 255;
        r[7] = get(4); r[5] = (a[5] + get(5)) & 255; r[6] = (a[6] + get(6)) & 255; index[i] = row.length; row.push(r); last = r;
      }
      out[name] = { row, index, nv };
    }
    return out;
  }

  window.makeCrew = function ({ scene, U, groundY, span, rollAt }) {
    const parts = unpack(), names = MODEL.mats, REAL = Object.fromEntries(names.map(n => [n, [new T.Color(LOOK[n][0]), new T.Color(LOOK[n][1] || LOOK[n][0]), LOOK[n][2]]]));
    /* how much each bone moves a point: [bone, share, bone, share, ...] */
    function pull(part, mat, x, y, z) {
      const s = x < 0 ? 1 : 0, ax = Math.abs(x);
      if (part === 'head') { const h = mat === 'SKIN' ? ss(1.455, 1.535, y) : 1; return [2, h, 1, 1 - h]; }
      if (mat === 'SHOE' || mat === 'SOLE' || mat === 'LACE') return [11 + s, 1]; if (mat === 'SOCK') return [9 + s, 1];
      if (part === 'legs') {
        const up = ss(0.97, 1.1, y), leg = ss(0.96, 0.815, y), shin = ss(0.565, 0.455, y), left = y > 0.8 ? ss(-0.04, 0.04, x) : 1 - s;
        return y < 0.75 ? [7 + s, 1 - shin, 9 + s, shin] : [0, 1 - up - leg, 1, up, 7, leg * left, 8, leg * (1 - left)];
      }
      const dx = ax - REST.shoulder.x, dy = y - REST.shoulder.y, dz = z - REST.shoulder.z, t = dx * REST.arm.x + dy * REST.arm.y, r = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - t * t));
      const arm = ss(-0.035, 0.075, t) * (1 - ss(0.068, 0.105, r)); if (arm > 0.999) { const f = ss(UPPER - 0.055, UPPER + 0.055, t); return [3 + s, 1 - f, 5 + s, f]; }
      const up = ss(0.97, 1.1, y), leg = 0.6 * ss(0.95, 0.8, y), left = ss(-0.06, 0.06, x); return [3 + s, arm, 1, up * (1 - arm), 0, (1 - up - leg) * (1 - arm), left > 0.5 ? 7 : 8, leg * (1 - arm)];
    }
    function geo(name, mirror) {
      const { row, index, nv } = parts[name], g = new T.BufferGeometry(), pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), rough = new Float32Array(nv), uv = new Float32Array(nv * 2), si = new Uint8Array(nv * 4), sw = new Float32Array(nv * 4), c = new T.Color(), logo = name.startsWith('logo'), m = mirror ? -1 : 1;
      row.forEach((r, i) => {
        const x = r[0] / MODEL.q, y = r[1] / MODEL.q, z = r[2] / MODEL.q, mat = names[r[7]]; pos.set([x * m, y, z], i * 3);
        let nx = r[3] / 127.5 - 1, ny = r[4] / 127.5 - 1; const nz = 1 - Math.abs(nx) - Math.abs(ny); if (nz < 0) { const ox = nx; nx = (1 - Math.abs(ny)) * (nx >= 0 ? 1 : -1); ny = (1 - Math.abs(ox)) * (ny >= 0 ? 1 : -1); } const l = Math.hypot(nx, ny, nz); nor.set([nx / l * m, ny / l, nz / l], i * 3);
        uv.set([r[6] / 255, r[5] / 255], i * 2); if (!logo) { const [a, b, k] = REAL[mat]; c.copy(a).lerp(b, r[6] / 255).multiplyScalar(r[5] / 255 * (mat === 'GLINT' ? 6 : 1)); col.set([c.r, c.g, c.b], i * 3); rough[i] = k; }
        if (!name.startsWith('hand') && name !== 'lens') { const w = pull(logo ? 'work' : name, logo ? 'TEE' : mat, x, y, z); for (let k = 0; k < w.length; k += 2) { si[i * 4 + k / 2] = w[k]; sw[i * 4 + k / 2] = Math.max(0, w[k + 1]); } }
      });
      g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('aRough', new T.BufferAttribute(rough, 1)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4));
      const ix = index.slice(); if (mirror) for (let i = 0; i < ix.length; i += 3) { const a = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = a; } g.setIndex(new T.BufferAttribute(ix, 1)); return g;
    }
    /* one material for all of him: roughness per part, fine strands in the hair, and a soft light round the edge */
    const rim = { value: 0.3 };
    const skinShader = s => {
      s.uniforms.uRim = rim;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aRough; varying float vRough; varying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRough = aRough; vRest = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying float vRough; varying vec3 vRest; uniform float uRim;
        float h1( vec3 p ){ p = fract( p * .3183099 + .1 ); p *= 17.; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
        float strands( vec3 x ){ vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3. - 2. * f ); return mix( mix( mix( h1( i ), h1( i + vec3( 1, 0, 0 ) ), f.x ), mix( h1( i + vec3( 0, 1, 0 ) ), h1( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( h1( i + vec3( 0, 0, 1 ) ), h1( i + vec3( 1, 0, 1 ) ), f.x ), mix( h1( i + vec3( 0, 1, 1 ) ), h1( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }`)
        .replace('#include <color_fragment>', '#include <color_fragment>\nif( vRough > 1.2 ){ float n = strands( vRest * vec3( 620., 80., 620. ) ) * .6 + strands( vRest * vec3( 1500., 160., 1500. ) ) * .4; diffuseColor.rgb *= mix( .45, 1.65, n ); }')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRough > 1.2 ? .62 : vRough;')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nif( vRough > 1.2 ){ material.specularColor *= .4; material.specularF90 = .3; }')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float e = pow( 1. - saturate( dot( normal, normalize( vViewPosition ) ) ), 3. ); totalEmissiveRadiance += ( diffuseColor.rgb * .8 + ( vRough > 1.2 ? .008 : .04 ) ) * vec3( 1., .95, .88 ) * e * uRim; }');
    };
    const cloth = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 1.25, side: T.DoubleSide });   // both sides, so a tightly bent sleeve never shows a gap cloth.onBeforeCompile = skinShader;
    const bare = cloth.clone(); bare.onBeforeCompile = skinShader; const glove = new T.MeshStandardMaterial({ color: 0x3b4145, roughness: 0.85 });

    const root = new T.Group(), man = new T.Group(), B = {}; root.add(man); scene.add(root); root.visible = false;
    const restOf = { hips: REST.hips, chest: REST.chest, head: REST.neck }; for (const [i, k] of ['L', 'R'].entries()) { const f = v => V(i ? -v.x : v.x, v.y, v.z); restOf['arm' + k] = f(REST.shoulder); restOf['fore' + k] = f(REST.shoulder.clone().addScaledVector(REST.arm, UPPER)); restOf['leg' + k] = f(REST.leg); restOf['shin' + k] = f(REST.knee); restOf['foot' + k] = f(REST.ankle); }
    const bones = BONES.map(n => { const b = B[n] = new T.Bone(); b.position.copy(restOf[n]); man.add(b); return b; });
    const skeleton = new T.Skeleton(bones, BONES.map(n => new T.Matrix4().makeTranslation(-restOf[n].x, -restOf[n].y, -restOf[n].z)));
    const worn = (name, mat = cloth) => { const m = new T.SkinnedMesh(geo(name), mat); m.bind(skeleton, new T.Matrix4()); m.frustumCulled = false; m.receiveShadow = true; man.add(m); return m; };
    const print = new T.MeshStandardMaterial({ map: new T.TextureLoader().load(LOGO, t => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; }), transparent: true, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); print.map.colorSpace = T.SRGBColorSpace;
    worn('head'); worn('legs'); const SUIT = [worn('suit'), worn('logoSuit', print)], WORK = [worn('work'), worn('logoTee', print), worn('logoBack', print)];
    /* glasses and eyelids ride on the head */
    const onHead = (g, mat, x, y, z) => { const m = new T.Mesh(g, mat); m.position.set(x, y, z).sub(REST.neck); m.frustumCulled = false; B.head.add(m); return m; };
    onHead(geo('lens'), new T.MeshStandardMaterial({ color: 0xe8f0f4, transparent: true, opacity: 0.14, roughness: 0.04, envMapIntensity: 1.6, depthWrite: false }), 0, 0, 0);
    const EYES = [1.4820 + 0.2090 * 1.2, 0.0060 + 0.0745 * 1.2], lids = onHead(merge([1, -1].map(s => tint(place(new T.SphereGeometry(0.0262, 18, 8, 0, TAU, 0, 0.92), s * 0.0462, 0, 0).toNonIndexed(), '#ab7350'))), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), 0, EYES[0], EYES[1]);
    /* hands: open, relaxed, holding, pointing, thumb up */
    const hands = [0, 1].map(i => { const g = new T.Group(), all = [0, 1, 2, 3, 4].map(k => { const m = new T.Mesh(geo('hand' + k, !!i), bare); m.frustumCulled = false; m.receiveShadow = true; g.add(m); return m; }); man.add(g); return { g, all }; });

    /* ---------- tools ---------- */
    const steel = new T.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.35, metalness: 0.45 }), plain = new T.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.75 });
    const box = (g, hex) => tint(g.index ? g.toNonIndexed() : g, hex), mesh = (list, mat = plain) => { const m = new T.Mesh(merge(list), mat); m.receiveShadow = true; m.frustumCulled = false; return m; };
    const kit = {}, tool = (name, ...list) => { const g = new T.Group(); g.add(...list); g.visible = false; man.add(g); kit[name] = g; return g; };
    const stick = (a, b, r, hex) => tint(limb([a, a.map((v, i) => (v + b[i]) / 2), b], r, r, 2, 8).toNonIndexed(), hex);
    /* the garden plan on a tablet */
    const screen = new T.Mesh(new T.PlaneGeometry(0.262, 0.186), new T.MeshStandardMaterial({ roughness: 0.25, emissive: 0xffffff, emissiveIntensity: 0.35, map: tex(512, 364, (g, w, h) => {
      g.fillStyle = '#f7f6ef'; g.fillRect(0, 0, w, h); g.fillStyle = '#12352a'; g.fillRect(0, 0, w, 40); g.fillStyle = '#f6c945'; g.fillRect(w - 98, 10, 80, 20); g.fillStyle = '#a9d47e'; g.beginPath(); g.moveTo(40, 330); g.bezierCurveTo(60, 200, 210, 250, 300, 170); g.lineTo(470, 190); g.lineTo(470, 330); g.fill(); g.fillStyle = '#d9c9a4'; g.fillRect(40, 66, 210, 92); g.fillStyle = '#7fc4e8'; g.fillRect(392, 206, 60, 34);
      g.fillStyle = '#8e6bd0'; g.beginPath(); g.arc(404, 112, 40, 0, TAU); g.fill(); g.fillStyle = '#5f9440'; for (const [x, y, r] of [[70, 316, 15], [110, 300, 12], [150, 322, 16], [440, 300, 14], [320, 96, 18], [346, 140, 12]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } g.strokeStyle = '#12352a'; g.lineWidth = 4; g.strokeRect(40, 58, 430, 280);
    }) })); screen.material.emissiveMap = screen.material.map; screen.position.z = 0.0062;
    tool('tablet', mesh([box(place(rbox(0.284, 0.208, 0.011, 0.005, 2), 0, 0, 0), '#1b1d21')], new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 })), screen);
    tool('shovel', mesh([stick([0, 0.02, 0], [0, -0.98, 0], 0.016, '#c08a4e'), stick([-0.06, 0.05, 0], [0.06, 0.05, 0], 0.015, '#2a2523'), stick([0, 0.05, 0], [0, -0.05, 0], 0.021, '#2a2523')]), (() => {
      const s = new T.Shape(); s.moveTo(-0.1, 0); s.lineTo(0.1, 0); s.quadraticCurveTo(0.11, -0.2, 0, -0.29); s.quadraticCurveTo(-0.11, -0.2, -0.1, 0); const g = new T.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false, curveSegments: 6 }), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + 5 * p.getX(i) ** 2); g.computeVertexNormals(); return mesh([box(place(g, 0, -0.95, 0), '#c3cbcd')], steel); })());
    const clod = new T.Mesh(boulder(0.1, 3, 0.8), new T.MeshStandardMaterial({ color: 0x7a4327, roughness: 1 })); clod.visible = false; man.add(clod);
    tool('mallet', mesh([stick([0, 0.05, 0], [0, -0.25, 0], 0.014, '#c08a4e'), box(place(new T.CylinderGeometry(0.042, 0.042, 0.13, 14), 0, -0.27, 0, Math.PI / 2), '#2a2523')]));
    tool('wrench', mesh([stick([0, 0.05, 0], [0, -0.2, 0], 0.012, '#c8402c'), box(place(rbox(0.075, 0.05, 0.022, 0.008), 0, -0.21, 0), '#c3cbcd')], steel));
    const wheels = [-0.2, 0.2].flatMap(z => [-0.27, 0.27].map(x => box(place(new T.CylinderGeometry(0.095, 0.095, 0.055, 18), x, 0.095, z, 0, 0, Math.PI / 2), '#23282a')));
    tool('mower', mesh([box(place(rbox(0.5, 0.15, 0.58, 0.05, 2), 0, 0.2, 0), '#3f7a3a'), box(place(rbox(0.26, 0.14, 0.28, 0.04, 2), 0, 0.33, 0.04), '#23282a'), box(place(new T.CylinderGeometry(0.09, 0.1, 0.05, 18), 0, 0.42, 0.04), '#f2c14a'), box(place(rbox(0.42, 0.26, 0.34, 0.06, 2), 0, 0.27, -0.42), '#3a3f3d'), ...wheels, ...[-0.21, 0.21].map(x => stick([x, 0.24, -0.2], [x, 0.95, -0.66], 0.014, '#2a2523')), stick([-0.21, 0.95, -0.66], [0.21, 0.95, -0.66], 0.016, '#2a2523')]));
    const blade = s => mesh([box(place(new T.BoxGeometry(0.03, 0.3, 0.008), 0, -0.17, 0), '#cdd5d6'), stick([0, 0, 0], [-s * 0.05, 0.27, 0], 0.014, '#c08a4e')], steel);
    const shears = tool('shears', blade(1), blade(-1));
    tool('hose', mesh([tint(limb([[0, 0, 0.02], [-0.05, -0.14, -0.12], [-0.26, -0.62, -0.2], [-0.42, -1.0, -0.42], [-0.72, -1.04, -1.0], [-0.4, -1.04, -1.7], [-0.9, -1.04, -2.3]], 0.02, 0.02, 40, 7).toNonIndexed(), '#2f7d46'), stick([0, 0, 0.0], [0, 0.03, 0.17], 0.02, '#f2a63a')]));
    /* water from the hose: droplets on a ballistic arc, the same idea as the sprinklers */
    const wet = (() => {
      const n = 420, a = new Float32Array(n * 4), r = rng(12); for (let i = 0; i < n * 4; i++) a[i] = r();
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('a', new T.BufferAttribute(a, 4));
      const p = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.time, uPx: U.px },
        vertexShader: `attribute vec4 a; uniform float uTime, uPx; varying float vA; void main(){ float u = fract( uTime * 1.15 + a.x ), s = .03 + .24 * u; vec3 q = vec3( ( a.y - .5 ) * s * 2., .03 + 1.0 * u - 2.05 * u * u + ( a.z - .5 ) * s, .18 + 2.3 * u ); vA = smoothstep( 0., .05, u ) * ( 1. - .5 * u );
          vec4 mv = modelViewMatrix * vec4( q, 1. ); gl_Position = projectionMatrix * mv; gl_PointSize = uPx * ( .6 + .7 * a.w ) / -mv.z; }`,
        fragmentShader: 'varying float vA; void main(){ float d = length( gl_PointCoord - .5 ); if( d > .5 ) discard; gl_FragColor = vec4( .93, .98, 1., vA * .85 * smoothstep( .5, .15, d ) ); }' })); p.frustumCulled = false; p.renderOrder = 5; return p; })();
    kit.hose.add(wet);

    /* ---------- a soft standing-man shadow, so the big shadow map need not be redrawn every frame ---------- */
    const shade = new T.Mesh(place(new T.PlaneGeometry(2.05, 0.95), 0.86, 0, 0, -Math.PI / 2), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, map: tex(256, 118, g => {
      g.filter = 'blur(3px)'; g.fillStyle = g.strokeStyle = '#120a04'; g.lineCap = 'round'; g.lineWidth = 13;
      for (const y of [50, 68]) { g.beginPath(); g.moveTo(24, y); g.lineTo(112, 59); g.stroke(); }
      g.beginPath(); g.ellipse(146, 59, 48, 25, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(212, 59, 19, 16, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(24, 59, 20, 22, 0, 0, TAU); g.fill();
    }) })); shade.rotation.y = Math.atan2(10, 11); shade.renderOrder = 2; root.add(shade);

    /* ---------- posing ---------- */
    const e = new T.Euler(0, 0, 0, 'YXZ'), a = V(), d = V(), pole = V(), joint = V(), end = V(), q = new T.Quaternion(), M = new T.Matrix4(), turn = (from, to) => new T.Quaternion().setFromUnitVectors(from, to), sides = [1, -1];   // his left is +x, his right is -x
    /* bend a two-part limb from s to t, with the joint pushed towards the pole */
    function bend(s, t, l1, l2, p) {
      d.copy(t).sub(s); const far = d.length(), len = clamp(far, 0.06, l1 + l2 - 0.002); d.divideScalar(far || 1);
      const along = (l1 * l1 - l2 * l2 + len * len) / (2 * len), out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
      p.addScaledVector(d, -p.dot(d)).normalize(); joint.copy(s).addScaledVector(d, along).addScaledVector(p, out); end.copy(s).addScaledVector(d, len);
    }
    /* where each hand shape touches what it holds, measured from the wrist (left hand) */
    const TOUCH = [[-0.014, -0.075, 0], [-0.004, -0.06, 0], [-0.03, -0.094, 0.002], [-0.006, -0.166, 0.028], [-0.02, -0.07, 0]];
    /* which way a hand faces: f = fingers, n = palm, rod = the thing it is wrapped round (runs along the thumb side) */
    function facing(s, f, h) {
      const F = f.clone(), N = V(), Z = V();
      if (h.rod) { Z.set(...h.rod).normalize(); F.addScaledVector(Z, -F.dot(Z)).normalize(); N.crossVectors(s > 0 ? F : Z, s > 0 ? Z : F); }
      else { N.set(...(h.n || [-s, 0, 0.12])); N.addScaledVector(F, -N.dot(F)).normalize(); Z.crossVectors(s > 0 ? N : F, s > 0 ? F : N); }
      return new T.Quaternion().setFromRotationMatrix(M.makeBasis(N.clone().multiplyScalar(-s), F.clone().negate(), Z));
    }
    const legDir = sides.map(s => V(s * (REST.knee.x - REST.leg.x), REST.knee.y - REST.leg.y, REST.knee.z).normalize()), shinDir = sides.map(s => V(s * (REST.ankle.x - REST.knee.x), REST.ankle.y - REST.knee.y, REST.ankle.z - REST.knee.z).normalize()), armDir = sides.map(s => V(s * REST.arm.x, REST.arm.y, 0));
    function pose(p, t) {
      const live = 0.007 * Math.sin(t * 1.7), pitch = (p.pitch || 0) + live, yaw = p.yaw || 0, roll = p.roll || 0, hips = B.hips, chest = B.chest;
      hips.position.set(...p.hip); hips.quaternion.setFromEuler(e.set(pitch * 0.35, yaw * 0.35, (p.sway || 0)));
      chest.position.copy(a.set(0, 0.05, 0).applyQuaternion(hips.quaternion)).add(hips.position); chest.quaternion.setFromEuler(e.set(pitch, yaw, roll));
      const local = v => v.sub(REST.chest).applyQuaternion(chest.quaternion).add(chest.position);
      B.head.position.copy(local(REST.neck.clone())); B.head.quaternion.setFromEuler(e.set(pitch * 0.35 + (p.nod || 0) + 0.012 * Math.sin(t * 1.1), yaw * 0.8 + (p.look || 0) + 0.03 * Math.sin(t * 0.6), roll * 0.5 + (p.tilt || 0)));
      sides.forEach((s, i) => {
        const k = i ? 'R' : 'L', foot = p.feet[i], h = p.hands[i];
        /* leg */
        const H = V(s * REST.leg.x, REST.leg.y, 0).sub(REST.hips).applyQuaternion(hips.quaternion).add(hips.position), A = V(foot[0], foot[1] + 0.09, foot[2]);
        bend(H, A, THIGH, SHIN, pole.set(s * 0.14, p.kneel && i === p.kneel - 1 ? -0.35 : 0.35, 1)); const back = hips.quaternion.clone().invert(), up = joint.clone().sub(H).normalize(), dn = end.clone().sub(joint).normalize();
        const leg = B['leg' + k], shin = B['shin' + k], ft = B['foot' + k]; leg.position.copy(H); leg.quaternion.copy(hips.quaternion).multiply(turn(legDir[i], up.applyQuaternion(back))); shin.position.copy(joint); shin.quaternion.copy(turn(shinDir[i].clone().applyQuaternion(leg.quaternion), dn)).multiply(leg.quaternion);
        ft.position.copy(end); ft.quaternion.setFromEuler(e.set(foot[3] || 0, s * 0.16, 0));
        /* arm: find the wrist from what the hand has to touch */
        const S = V(s * REST.shoulder.x, REST.shoulder.y, REST.shoulder.z); local(S); S.y += 0.035 * clamp((h.p[1] - S.y) / 0.35); const goal = V(...h.p), f = goal.clone().sub(S).normalize(), W = V(); let Q;
        for (let n = 0; n < 4; n++) { if (h.f) f.set(...h.f).normalize(); Q = facing(s, f, h); const o = TOUCH[h.k]; W.set(o[0] * s, o[1], o[2]).applyQuaternion(Q); W.subVectors(goal, W); bend(S, W, UPPER, FORE, pole.set(s * (h.out ?? p.out ?? 0.5), h.p[1] > S.y ? -0.5 : -0.75, -0.55)); f.copy(end).sub(joint).normalize(); }
        const un = chest.quaternion.clone().invert(), du = joint.clone().sub(S).normalize(), df = f.clone(), arm = B['arm' + k], fore = B['fore' + k]; arm.position.copy(S); arm.quaternion.copy(chest.quaternion).multiply(turn(armDir[i], du.clone().applyQuaternion(un))); fore.position.copy(joint); fore.quaternion.copy(turn(du, df)).multiply(arm.quaternion);
        const hand = hands[i]; hand.g.position.copy(end); hand.g.quaternion.copy(Q); hand.all.forEach((m, n) => { m.visible = n === h.k; m.material = p.gloves ? glove : bare; });
      });
    }
    const walk = (ph, L, lift = 0.1) => { ph -= Math.floor(ph); if (ph < 0.6) return [lerp(L / 2, -L / 2, ph / 0.6), 0, ph < 0.1 ? -0.28 * (1 - ph / 0.1) : ph > 0.42 ? 0.55 * ss(0.42, 0.6, ph) : 0]; const u = (ph - 0.6) / 0.4; return [lerp(-L / 2, L / 2, ss(0, 1, u)), lift * Math.sin(u * Math.PI), lerp(0.55, -0.28, ss(0, 1, u))]; };
    const stride = (ph, L, w = 0.1, lift) => [ph, ph + 0.5].map((f, i) => { const [z, y, r] = walk(f, L, lift); return [sides[i] * w, y + 0.05 * Math.max(0, r), z, r]; });
    const along = (g, from, to) => { g.position.copy(from); g.quaternion.setFromUnitVectors(DOWN, a.copy(to).sub(from).normalize()); };
    const keys = (list, u) => { let i = 0; while (i < list.length - 2 && u >= list[i + 1][0]) i++; const [t0, A] = list[i], [t1, C] = list[i + 1], k = ss(0, 1, (u - t0) / (t1 - t0)); return A.map((v, j) => lerp(v, C[j], k)); };
    /* hand helpers: by his side, and part of the way from one position to another */
    const hang = (s, z = 0.05) => ({ p: [s * 0.3, 0.845, z], k: 1, f: [s * 0.06, -1, 0.1], n: [-s, 0, 0.15], out: 1 });
    const blend = (A, C, u) => { const m = (x, y) => (x && y ? x.map((v, i) => lerp(v, y[i], u)) : undefined); return { p: m(A.p, C.p), f: m(A.f, C.f), n: m(A.n, C.n), rod: u < 0.5 ? A.rod : C.rod, k: u < 0.5 ? A.k : C.k, out: lerp(A.out ?? 0.5, C.out ?? 0.5, u) }; };
    const pulse = (c, from, to, soft = 0.55) => ss(from, from + soft, c) * (1 - ss(to - soft, to, c));
    /* the tablet in his right hand: down at his side (0), or up where he can read it (1) */
    const tablet = up => { const g = kit.tablet; g.visible = true; g.position.set(lerp(-0.335, 0.02, up), lerp(0.74, 1.165, up), lerp(0.06, 0.37, up)); g.quaternion.setFromEuler(e.set(lerp(0, -0.95, up), lerp(-Math.PI / 2 - 0.12, 0, up), lerp(Math.PI / 2, 0, up), 'YXZ')); return blend({ p: [-0.318, 0.85, 0.06], k: 2, f: [-0.05, -1, 0.05], rod: [0, 0.05, 1], out: 1 }, { p: [-0.125, 1.13, 0.345], k: 2, f: [0.55, 0.3, 0.75], rod: [-0.35, 0.75, -0.45], out: 0.7 }, up); };

    let spot = null;
    const JOBS = {
      /* meets you: waves, shows you the garden, checks the plan */
      host(t) {
        const c = t % 15, w = pulse(c, 0.2, 3.6), show = pulse(c, 4.1, 8.6, 0.7), read = pulse(c, 9.1, 14, 0.7), tap = pulse(c, 10.2, 13.2, 0.4), sway = Math.sin(t * 0.9), right = tablet(read); let left = hang(1);
        left = blend(left, { p: [0.52 + 0.075 * Math.sin(t * 9.5), 1.74, 0.16], k: 0, f: [0.10 + 0.32 * Math.sin(t * 9.5), 1, 0.06], n: [0, -0.1, 1], out: 0.8 }, w); left = blend(left, { p: [0.62, 1.16 + 0.015 * Math.sin(t * 2.2), 0.3], k: 0, f: [0.9, 0.12, 0.42], n: [-0.1, 0.92, 0.35], out: 0.2 }, show); left = blend(left, { p: [0.06 + 0.03 * Math.sin(t * 2.1), 1.185, 0.37 + 0.012 * Math.sin(t * 7)], k: 3, f: [-0.45, -0.32, 0.75], n: [-0.2, -0.9, -0.3], out: 0.7 }, tap);
        return { x: spot?.x ?? 0.2, z: spot?.z ?? 3.4, face: spot?.face ?? -0.46, suit: 1, hip: [0.014 * sway, 0.952, 0], sway: 0.02 * sway, yaw: 0.16 * show - 0.05 * w, roll: -0.03 * w, nod: (spot ? -0.17 : -0.12) + 0.42 * read, look: 0.34 * show * (1 - pulse(c, 6.2, 8.8, 0.5)), tilt: 0.06 * w - 0.03 * show, feet: [[0.125, 0, 0.04], [-0.125, 0, -0.03]], hands: [left, right] };
      },
      /* thumbs up, job done */
      cheer(t) {
        const c = t % 5, up = pulse(c, 0.1, 3.8, 0.45), sway = Math.sin(t * 0.9);
        return { x: spot?.x ?? 0.6, z: spot?.z ?? 3.2, face: spot?.face ?? -0.6, suit: 1, hip: [0.014 * sway, 0.952, 0], sway: 0.02 * sway, nod: -0.1 - 0.05 * up, tilt: 0.05 * up, yaw: -0.1 * up, feet: [[0.125, 0, 0.04], [-0.125, 0, -0.03]], hands: [blend(hang(1), { p: [0.27, 1.24 + 0.02 * Math.sin(t * 6), 0.36], k: 4, f: [-0.45, 0.12, 0.85], n: [-0.85, 0, -0.45], out: 0.8 }, up), tablet(0)] };
      },
      /* pushes the mower up and down the lawn, and stops at each end to turn and wave */
      mow(t) {
        const L = 7.8, run = L / 1.1, rest = 3.6, c = t % (2 * (run + rest)), back = c >= run + rest, u = back ? c - run - rest : c, X0 = -3.7, z0 = back ? 3.25 : 2.45, z1 = back ? 2.45 : 3.25, dir = back ? -1 : 1, going = u < run;
        const w = clamp((u - run) / rest), x = X0 + (back ? L : 0) + dir * Math.min(L, u * 1.1), side = dir * Math.PI / 2, front = -0.35;
        const face = going ? side : w < 0.5 ? lerp(side, front, ss(0, 0.26, w)) : lerp(front, -side, ss(0.72, 1, w)), wave = ss(0.2, 0.34, w) * (1 - ss(0.68, 0.8, w)), hold = s => ({ p: [s * 0.17, 0.952, 0.40], k: 2, rod: [-s, 0, 0], out: 0.75 });
        kit.mower.visible = true; kit.mower.position.set(0, 0, 1.06);
        return { x, z: going ? z0 : lerp(z0, z1, ss(0.7, 1, w)), face, hip: [0, 0.925 + (going ? 0.014 * Math.cos(u * 14) : 0), -0.02], pitch: lerp(0.16, 0.03, wave), nod: lerp(0.08, -0.12, wave), feet: going || w > 0.72 || w < 0.24 ? stride(u * 1.1 / 1.1, going ? 0.66 : 0.24) : [[0.12, 0, 0.04], [-0.12, 0, -0.04]],
          hands: [hold(1), wave > 0.01 ? blend({ ...hold(-1), f: [0, -0.3, 1], n: [0, -1, 0] }, { p: [-0.52 + 0.075 * Math.sin(t * 9.5), 1.72, 0.14], k: 0, f: [-0.1 + 0.32 * Math.sin(t * 9.5), 1, 0.06], n: [0, -0.1, 1], out: 0.8 }, wave) : hold(-1)] };
      },
      /* reads the plan on the tablet, then points out what goes where */
      plan(t) {
        const c = t % 6.4, point = pulse(c, 2.2, 5.9, 0.6), dirs = [[0.66, 1.42, 0.42], [0.42, 1.36, 0.66], [0.72, 1.44, 0.12]][Math.floor(t / 6.4) % 3], sway = Math.sin(t * 1.1), tap = { p: [0.06 + 0.03 * Math.sin(t * 2.1), 1.185, 0.37 + 0.012 * Math.sin(t * 7)], k: 3, f: [-0.45, -0.32, 0.75], n: [-0.2, -0.9, -0.3], out: 0.7 };
        return { x: -1.1, z: 2.2, face: -0.62, suit: 1, hip: [0.012 * sway, 0.952, 0], sway: 0.015 * sway, yaw: 0.2 * point, nod: lerp(0.3, -0.1, point), look: 0.3 * point * (1 - pulse(c, 3.6, 5.6, 0.4)), feet: [[0.125, 0, 0.05], [-0.13, 0, -0.03]], hands: [blend(tap, { p: dirs, k: 3, f: [dirs[0], dirs[1] - 1.42, dirs[2]], n: [0.1, -1, 0], out: 0.5 }, point), tablet(1 - 0.25 * point)] };
      },
      /* digs, lifts, and throws it on the heap */
      shovel(t) {
        const u = t / 2.7 % 1, [ax, ay, az, bx, by, bz, pitch, yaw, h, low] = keys([[0, [-0.14, 1.12, 0.22, 0.05, 0.3, 0.95, 0.36, -0.32, 0.92, 0.27]], [0.2, [-0.08, 1.0, 0.36, 0.04, -0.16, 0.84, 0.56, -0.32, 0.87, 0.22]], [0.38, [-0.14, 0.76, 0.14, 0.06, 0.1, 1.0, 0.8, -0.36, 0.8, 0.22]], [0.55, [-0.17, 0.92, 0.12, 0.14, 0.55, 1.0, 0.46, -0.24, 0.89, 0.27]], [0.72, [-0.02, 1.0, 0.26, 0.95, 0.92, 0.62, 0.2, 0.3, 0.92, 0.38]], [0.82, [-0.04, 1.0, 0.24, 0.85, 0.8, 0.62, 0.2, 0.28, 0.92, 0.38]], [1, [-0.14, 1.12, 0.22, 0.05, 0.3, 0.95, 0.36, -0.32, 0.92, 0.27]]], u);
        const A = V(ax, ay, az), C = V(bx, by, bz), dir = C.clone().sub(A).normalize(), grip = A.clone().addScaledVector(dir, low), tip = A.clone().addScaledVector(dir, 1.12), rod = dir.toArray();
        kit.shovel.visible = true; along(kit.shovel, A, C); kit.shovel.rotateY(Math.PI);
        const fly = clamp((u - 0.7) / 0.16); clod.visible = u > 0.36 && u < 0.86; clod.position.copy(tip).add(a.set(fly * 1.0, 0.07 + 0.5 * fly - 1.15 * fly * fly, fly * 0.1)); clod.rotation.set(fly * 5, fly * 3, 0);
        return { x: -0.75, z: 4.35, face: -1.15, gloves: 1, hip: [0, h, -0.04], pitch, yaw, nod: 0.12, feet: [[0.15, 0, 0.26], [-0.15, 0, -0.2]], hands: [{ p: grip.toArray(), k: 2, rod: rod.map(v => -v) }, { p: A.clone().addScaledVector(dir, 0.03).toArray(), k: 2, rod, out: 0.8 }] };
      },
      /* on one knee, tightening a pipe fitting */
      pipe(t) {
        const twist = 0.75 * Math.sin(t * 2.6), y = 0.16; kit.wrench.visible = true; const h = V(-0.1 + 0.16 * Math.sin(twist), y + 0.16 * Math.cos(twist) * 0.55, 0.5), w = V(-0.02, 0.05, 0.6).sub(h).normalize(); kit.wrench.position.copy(h); kit.wrench.quaternion.setFromUnitVectors(DOWN, w);
        return { x: 1.6, z: -1.35, face: 1.35, gloves: 1, kneel: 2, low: 1, hip: [0, 0.41, 0.03], pitch: 1.08 + 0.03 * twist, nod: -0.1, feet: [[0.15, 0, 0.3], [-0.12, 0.02, -0.47, 1.1]], hands: [{ p: [0.17, 0.13, 0.56], k: 2, rod: [0.3, 0, -1] }, { p: h.toArray(), k: 2, rod: w.toArray() }] };
      },
      /* on one knee, tapping a paver level */
      pave(t) {
        const c = t % 3.6, hit = c < 2.7, u = c / 0.9 % 1, up = hit ? (u < 0.62 ? ss(0, 0.62, u) : 1 - ((u - 0.62) / 0.38) ** 2) : 0.25;
        kit.mallet.visible = true; const h = V(-0.15, 0.24 + 0.3 * up, 0.42 - 0.08 * up); kit.mallet.position.copy(h); kit.mallet.quaternion.setFromEuler(e.set(lerp(-1.15, -2.2, up), 0, 0));
        return { x: 0.75, z: -1.2, face: 2.2, gloves: 1, kneel: 2, low: 1, hip: [0, 0.4, 0.03], pitch: 1.16 - 0.06 * up, nod: -0.1, feet: [[0.15, 0, 0.3], [-0.12, 0.02, -0.47, 1.1]], hands: [{ p: [0.19, 0.05, 0.54], k: 0, f: [-0.12, -0.15, 0.98], n: [0, -1, -0.15] }, { p: h.toArray(), k: 2, rod: DOWN.clone().applyQuaternion(kit.mallet.quaternion).toArray() }] };
      },
      /* bends to push a roll of turf along as it unrolls */
      roll(t, s) {
        const p = clamp((s.lawn - 0.3) / 0.5), [x0, x1] = span, x = lerp(x0, x1, p), up = ss(0.93, 1, p), r = lerp(0.3, 0.09, Math.sqrt(p)), fat = (r - 0.09) / 0.21;    // r: what is left on the roll
        const push = i => blend({ p: [i * 0.17, (0.03 + 1.8 * r) / SIZE, 0.47], k: 0, f: [0, -0.1, 1], n: [0, -0.8, 0.6], out: 0.9 }, hang(i), up);
        return { x: x - 0.53, z: rollAt, face: Math.PI / 2, gloves: 1, low: 0.6 * (1 - up), hip: [0, lerp(lerp(0.55, 0.74, fat), 0.94, up), lerp(-0.14, 0, up)], pitch: lerp(lerp(1.24, 1.02, fat), 0.08, up), nod: lerp(-0.35, 0, up), feet: stride(x / 1.7, 0.46 * (1 - up), 0.13, 0.08), hands: [push(1), push(-1)] };
      },
      /* clips the round shrubs along the front bed */
      prune(t) {
        const c = t % 5, snip = c < 3.9 ? 0.5 + 0.5 * Math.sin(t * 11) : 0.35, move = 0.24 * Math.sin(t * 0.5), px = 0.02 + 0.1 * Math.sin(t * 0.9), piv = V(px, 0.72, 0.64); kit.shears.visible = true; kit.shears.position.copy(piv); kit.shears.rotation.set(-0.95, 0, 0);
        shears.children[0].rotation.z = 0.05 + 0.3 * snip; shears.children[1].rotation.z = -0.05 - 0.3 * snip;
        const g = s => { const w = V(s * 0.0425, 0.23, 0).applyEuler(new T.Euler(0, 0, -s * (0.05 + 0.3 * snip))), rod = w.clone().normalize().applyEuler(kit.shears.rotation).toArray(); return { p: w.applyEuler(kit.shears.rotation).add(piv).toArray(), k: 2, rod, out: 0.9 }; };
        return { x: -3.75 + move, z: 4.28 - 0.1 * move, face: -0.3, gloves: 1, hip: [0, 0.88, -0.12], pitch: 0.56, nod: 0.02, feet: [[0.17, 0, 0.1], [-0.17, 0, -0.08]], hands: [g(1), g(-1)] };
      },
      /* waters the front bed in the cool of the evening */
      hose(t) {
        const s = 0.42 * Math.sin(t * 0.6), y = 1.06; kit.hose.visible = true; kit.hose.position.set(0.32 * Math.sin(s), y, 0.36 * Math.cos(s)); kit.hose.rotation.set(-0.05, s, 0); const rod = [Math.sin(s), 0.05, Math.cos(s)];
        return { x: -1.0, z: 4.15, face: -1.3, hip: [0.01 * Math.sin(t), 0.95, 0], pitch: 0.04, yaw: s * 0.6, nod: 0.08, look: s * 0.2, feet: [[0.13, 0, 0.1], [-0.13, 0, -0.06]], hands: [{ p: [0.32 * Math.sin(s) - 0.01, y - 0.05, 0.36 * Math.cos(s) - 0.05], k: 2, rod, out: 0.8 }, { p: [0.32 * Math.sin(s) + 0.01, y + 0.012, 0.36 * Math.cos(s) + 0.06], k: 2, rod, out: 0.8 }] };
      }
    };
    JOBS.wave = JOBS.host;

    let want = '', now = '', k = 0, start = 0, fresh = true;
    return {
      root, man, hold: null, get job() { return now; },                 // hold: one frozen moment, for people who switch animation off
      /* ask for a job; he pops out of one place and into the next, like everything else in the yard */
      set(job, dt) { want = JOBS[job] ? job : ''; if (want !== now) { k -= dt / 0.16; if (k <= 0) { k = 0; now = want; fresh = true; } } else if (now) k = Math.min(1, k + dt / 0.32); },
      /* stand him somewhere else, at another size: { x, y, z, face, size }; null puts him back in the yard */
      put(where) { spot = where; },
      update(t, s) {
        root.visible = !!now && k > 0.01; if (!root.visible) return;
        for (const n in kit) kit[n].visible = false; clod.visible = false;
        if (fresh) { start = t; fresh = false; }
        const p = JOBS[now](this.hold ?? Math.max(0, t - start), s), scale = spot?.size || 1, size = SIZE * scale * Math.max(1e-3, easeBack(k)); pose(p, t);
        SUIT.forEach(m => { m.visible = !!p.suit; }); WORK.forEach(m => { m.visible = !p.suit; });
        const b = (t * 0.27) % 1 * 3.7, shut = b < 0.16 ? Math.sin(b / 0.16 * Math.PI) : 0; lids.rotation.x = lerp(-0.35, 1.12, shut);
        root.position.set(p.x, spot?.y ?? groundY(p.x, p.z, s), p.z); man.rotation.y = p.face; man.scale.setScalar(size); rim.value = lerp(0.3, 1.1, s.dusk); cloth.envMapIntensity = bare.envMapIntensity = lerp(0.8, 0.62, s.dusk);
        shade.position.y = spot ? 0.03 : s.lawn > 0.5 && groundY.onLawn(p.x, p.z) ? 0.075 : 0.03; shade.scale.set(size * (1 - 0.42 * (p.low || 0)), 1, size); shade.material.opacity = 0.42 * k * (1 - 0.8 * s.dusk);
      }
    };
  };
})();
