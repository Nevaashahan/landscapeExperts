/* garden.js
   One Adelaide backyard, modelled in real time. It can be anywhere between a bare block and a finished garden.
   createGarden(canvas) returns { set, view, render, project, resize }.
   Units are metres: the yard is 16 across (x) by 12 deep (z), y is up. */
(function () {
  'use strict';
  const K = window.GardenKit;
  if (!K) return;
  const { T, TAU, clamp, lerp, ss, easeBack, rng, fbm, place, merge, rbox, limb, boulder, inside, slab, curve, edging, tex, speckle, grain, timberTex, SOFT_FRAG, foliage, clumpGeo, bladeMaterial, tint, plant } = K;

  /* ---------- the plan ---------- */
  const BASE = -2.2, TOP = 0.9;                       // underside of the slice, height of the upper level
  const HOUSE = { x0: -7.75, x1: 2.1, z0: -5.95, z1: -3.3 };
  const WX = 3.4, WZ = 1.6, WR = 1.4;                 // retaining wall: runs down x = WX, turns, runs along z = WZ
  /* distance inside the upper level (positive) or outside it (negative) */
  function upper(x, z) {
    const dx = WX + WR - x, dz = z - (WZ - WR);
    if (dx > 0 && dz > 0) return WR - Math.hypot(dx, dz);
    if (dx <= 0 && dz > 0) return WZ - z;
    if (dx > 0) return x - WX;
    return Math.min(x - WX, WZ - z);
  }
  const arc = (r, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI - (i / n) * Math.PI / 2; return [WX + WR + r * Math.cos(a), WZ - WR + r * Math.sin(a)]; });
  const LEFT = curve([[-6.25, 0.12], [-6.65, 1.5], [-5.95, 3.0], [-4.3, 4.25], [-2.3, 5.05], [-0.9, 6]], 34);
  const FOOT = curve([[2.5, -1.42], [2.5, 0.2], [2.85, 1.45], [3.75, 2.45], [4.75, 3.0]], 26);
  const RIGHT = curve([[8, 4.25], [7.0, 4.6], [6.2, 5.2], [5.75, 6]], 14);
  const LAWN = [[-1.05, 0.12], [-1.05, -1.42], ...FOOT, [8, 3.0], ...RIGHT, ...LEFT.slice().reverse()];
  const BEDS = [
    [[-8, -3.3], [-7.62, -3.3], [-7.62, 0.12], ...LEFT, [-8, 6]],
    [...FOOT, [8, 3.0], [8, 1.77], ...arc(1.57).reverse(), [3.23, -1.42]],
    [...RIGHT, [8, 6]]
  ];
  const UPPER = [[3.57, -5.95], ...arc(1.23), [8, 1.43], [8, -5.95]];
  const GRAVEL = (() => {
    const p = [[3.6, -3.2], [4.35, -3.0], [5.0, -2.2], [6.0, -1.65], [6.55, -0.6], [6.2, 0.5], [5.3, 0.98], [4.3, 0.72], [3.78, 0], [3.6, -1.2]];
    return new T.CatmullRomCurve3(p.map(a => new T.Vector3(a[0], 0, a[1])), true, 'catmullrom', 0.5).getSpacedPoints(60).slice(0, -1).map(v => [Math.max(3.58, v.x), v.z]);
  })();
  const Z_LAWN = -1.42, STRIP = 0.75, STRIPS = 10;
  const SPANS = Array.from({ length: STRIPS }, (_, i) => {
    const z = Z_LAWN + (i + 0.5) * STRIP, xs = [];
    for (let a = 0, b = LAWN.length - 1; a < LAWN.length; b = a++) {
      const [xi, zi] = LAWN[a], [xj, zj] = LAWN[b];
      if ((zi > z) !== (zj > z)) xs.push(((xj - xi) * (z - zi)) / (zj - zi) + xi);
    }
    return xs.length ? [Math.min(...xs) - 0.1, Math.max(...xs) + 0.1] : [0, 1];
  });
  /* when turf reaches a point, as a fraction of the lawn stage */
  const turfAt = (x, z) => { const i = clamp(Math.floor((z - Z_LAWN) / STRIP), 0, STRIPS - 1), s = SPANS[i]; return i * 0.05 + 0.5 * (x - s[0]) / (s[1] - s[0]); };

  const doneH = (x, z) => lerp(-0.03, TOP - 0.06, ss(-0.02, 0.1, upper(x, z)));
  function rawH(x, z) {
    const h = -0.06 + 1.02 * ss(-1.5, 8, x) * ss(5.5, -5, z) + (fbm(x * 0.55 + 10, z * 0.55 + 10) - 0.5) * 0.62 + (fbm(x * 1.9 + 40, z * 1.9) - 0.5) * 0.2;
    const d = Math.max(HOUSE.x0 - x, x - HOUSE.x1, z - HOUSE.z1, 0);
    return lerp(-0.03, h, ss(0.15, 1.8, d));
  }

  window.createGarden = function (canvas, opt = {}) {
    const small = !!opt.small;
    const U = { time: { value: 0 }, lawn: { value: 0 }, bloom: { value: 0 }, dusk: { value: 0 }, raw: { value: 1 }, ao: { value: new T.Vector3(1, 0, 0) }, spray: { value: 0 }, px: { value: 1 } };
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!opt.still });
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(27, 1, 5, 200);
    const setters = [];                                // each reacts to the build state
    const add = (o, parent = scene) => { parent.add(o); return o; };
    const mesh = (g, m, cast = true, recv = true) => { const o = new T.Mesh(g, m); o.castShadow = cast; o.receiveShadow = recv; return o; };
    const std = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: 0.85, ...o });

    /* ---------- light ---------- */
    const sky = () => {
      const s = new T.Scene();
      s.add(new T.Mesh(new T.SphereGeometry(50, 32, 16), new T.ShaderMaterial({
        side: T.BackSide,
        vertexShader: 'varying vec3 p; void main(){ p = normalize( position ); gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
        fragmentShader: `varying vec3 p; void main(){
          vec3 c = p.y > 0. ? mix( vec3( 1., .92, .78 ), vec3( .40, .64, 1. ), pow( p.y, .55 ) ) : mix( vec3( .78, .62, .42 ), vec3( .34, .26, .17 ), pow( -p.y, .5 ) );
          float s = max( dot( p, normalize( vec3( -.52, .74, .43 ) ) ), 0. );
          gl_FragColor = vec4( c + vec3( 1., .88, .66 ) * pow( s, 30. ) * 5., 1. ); }`
      })));
      const pm = new T.PMREMGenerator(renderer), t = pm.fromScene(s, 0.03).texture;
      pm.dispose();
      return t;
    };
    scene.environment = sky();
    const sun = add(new T.DirectionalLight(0xffeed2, 3));
    sun.position.set(-11, 17, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(opt.shadow || (small ? 1536 : 2048));
    Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 12, bottom: -12, near: 4, far: 46 });
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2.6;
    const hemi = add(new T.HemisphereLight(0xa793ff, 0x33203a, 0));
    const lamp = (x, y, z, c, dist) => { const l = add(new T.PointLight(c, 0, dist, 1.8)); l.position.set(x, y, z); return l; };
    const lamps = [[lamp(-4.4, 2.15, -1.5, 0xffb765, 9), 26], [lamp(5.7, 1.35, -2.1, 0xffc7a0, 7), 17], [lamp(4.95, 1.35, -0.25, 0xff8a3a, 5), 8]];

    /* ---------- soft contact shading, worked out from the plan ---------- */
    const aoTex = (() => {
      const w = 256, h = 192, a = new Uint8Array(w * h * 4);
      const rect = (x, z, x0, x1, z0, z1) => { const dx = Math.max(x0 - x, x - x1), dz = Math.max(z0 - z, z - z1); return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)); };
      const f = (d, k, fall) => 1 - k * Math.exp(-Math.max(d, 0) / fall);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const x = -8 + (i + 0.5) / w * 16, z = -6 + (j + 0.5) / h * 12, up = upper(x, z);
        const r = f(rect(x, z, HOUSE.x0, HOUSE.x1, HOUSE.z0, HOUSE.z1), 0.62, 0.6) * (up > 0 ? f(z + 5.9, 0.4, 0.4) * f(8 - x, 0.25, 0.4) : 1);
        let g = up < 0 ? f(-up - 0.12, 0.62, 0.42) : f(up - 0.1, 0.2, 0.2);
        g *= f(rect(x, z, 2.2, 3.4, -3.1, -1.7), 0.4, 0.25) * f(rect(x, z, 5, 7, 1.7, 2.8), 0.45, 0.25) * f(rect(x, z, -6.5, -4.7, -2.3, -0.8), 0.42, 0.35);
        let b = 1;
        for (const [px, pz, pr] of BALLS) b *= f(Math.hypot(x - px, z - pz) - pr * 0.7, 0.5, 0.22);
        b *= 1 - 0.3 * ss(2.6, 0.4, Math.hypot(x - 6.4, z + 3.3)) * (up > 0 ? 1 : 0);
        b *= up > 0 ? f(rect(x, z, 3.9, 7.8, -5.7, -5), 0.5, 0.3) : 1;
        const o = (j * w + i) * 4; a[o] = r * 255; a[o + 1] = g * 255; a[o + 2] = b * 255; a[o + 3] = 255;
      }
      const t = new T.DataTexture(a, w, h); t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true;
      return t;
    })();
    /* anything lying on the ground picks up that shading; frag adds extra colour work */
    function ground(m, key = '', frag = '', head = '') {
      m.onBeforeCompile = s => {
        s.uniforms.uAO = { value: aoTex }; s.uniforms.uAOk = U.ao; s.uniforms.uRaw = U.raw; s.uniforms.uLawn = U.lawn; s.uniforms.uTime = U.time;
        s.uniforms.uS = { value: SPANS.map(v => new T.Vector2(...v)) };
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
          .replace('#include <project_vertex>', `#include <project_vertex>
            { vec4 w4 = vec4( transformed, 1. );
              #ifdef USE_INSTANCING
                w4 = instanceMatrix * w4;
              #endif
              vW = ( modelMatrix * w4 ).xyz; }`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
            varying vec3 vW; uniform sampler2D uAO; uniform vec3 uAOk; uniform float uRaw; uniform float uLawn; uniform float uTime; uniform vec2 uS[ ${STRIPS} ];
            float turfAt( vec2 p ){ float f = clamp( floor( ( p.y - ${Z_LAWN.toFixed(2)} ) / ${STRIP.toFixed(2)} ), 0., ${(STRIPS - 1).toFixed(1)} ); vec2 s = uS[ int( f ) ]; return f * .05 + .5 * ( p.x - s.x ) / ( s.y - s.x ); }
            ${head}`)
          .replace('#include <color_fragment>', `#include <color_fragment>
            { vec3 ao = texture2D( uAO, vec2( ( vW.x + 8. ) / 16., ( vW.z + 6. ) / 12. ) ).rgb;
              diffuseColor.rgb *= mix( 1., ao.r, uAOk.r ) * mix( 1., ao.g, uAOk.g ) * mix( 1., ao.b, uAOk.b );
              ${frag} }`);
        if (key === 'water') s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `
            { vec2 q = vW.xz * 6.; vec3 wn = normalize( vec3( .07 * sin( q.x * 1.3 + uTime * 2.1 ) + .06 * sin( q.y * 2.3 - uTime * 1.7 + q.x ), 1., .07 * cos( q.y * 1.7 + uTime * 1.9 ) + .06 * sin( q.x * 2.6 + uTime * 1.3 ) ) );
              normal = normalize( ( viewMatrix * vec4( wn, 0. ) ).xyz ); }`);
      };
      m.customProgramCacheKey = () => 'ground' + key;
      return m;
    }

    /* ---------- textures ---------- */
    const soilTex = grain('#b0623c', ['#8a4526', '#d18a5c', '#6f351d', '#e0a878', '#9c5230'], 3);
    const mulchTex = tex(512, 512, (g, w, h) => {
      const r = rng(8); g.fillStyle = '#3d2618'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) {
        g.save(); g.translate(r() * w, r() * h); g.rotate(r() * TAU); g.globalAlpha = 0.75;
        g.fillStyle = ['#5a3821', '#2a1810', '#74492c', '#4a2d1b', '#8a5c3a'][(r() * 5) | 0]; g.fillRect(-9, -2.4, 10 + r() * 14, 2.5 + r() * 3.6); g.restore();
      }
    });
    const stoneTex = grain('#e6cfa2', ['#c9a878', '#f5e6c4', '#b58e5e', '#fff3d8', '#d8b888'], 12, 4200, 2.6);
    const paveTex = grain('#e9e2d2', ['#cfc6b2', '#fbf6ea', '#b9ae98', '#ded4c0'], 14, 4600, 2);
    const gravelTex = grain('#d9c39a', ['#b8986a', '#f3e4c0', '#9c7d54', '#fff2d2', '#c7a878'], 15, 9000, 4.4);
    const wood = timberTex('#b06f3f', '#6d3b1c', '#d79a62', 21), woodPale = timberTex('#c99a68', '#8d6238', '#ecc797', 22);

    /* ---------- the slice of ground ---------- */
    const soil = ground(std(0xffffff, { map: soilTex, bumpMap: soilTex, bumpScale: 1.1, roughness: 0.95 }), 'soil', `
      float patchy = texture2D( map, vW.xz * .045 ).r * .6 + texture2D( map, vW.zx * .11 + .3 ).g * .7;
      vec3 straw = vec3( .62, .47, .22 ) * ( .7 + .6 * texture2D( map, vW.xz * .9 ).r );
      diffuseColor.rgb = mix( diffuseColor.rgb, straw, uRaw * smoothstep( .47, .66, patchy ) * .85 );`);
    {
      const NX = small ? 112 : 160, NZ = small ? 84 : 120;
      const build = f => {
        const g = new T.PlaneGeometry(16, 12, NX, NZ); g.rotateX(-Math.PI / 2);
        const p = g.attributes.position, u = g.attributes.uv;
        for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, f(x, z)); u.setXY(i, x / 2.6, z / 2.6); }
        g.computeVertexNormals();
        return g;
      };
      const g = build(rawH), done = build(doneH);
      g.morphAttributes.position = [done.attributes.position]; g.morphAttributes.normal = [done.attributes.normal];
      const land = add(mesh(g, soil));
      const strata = tex(2048, 870, (c, w, h) => {
        const r = rng(9), m = h / 3.4;
        const wave = (x, a, k, p) => a * (Math.sin(x / w * TAU * k + p) + 0.5 * Math.sin(x / w * TAU * (2 * k + 1) + p * 2) + 0.3 * Math.sin(x / w * TAU * (5 * k + 2) + p * 3));
        const band = (top, amp, k, p, dots, fill) => {
          c.save(); c.beginPath(); c.moveTo(0, h);
          for (let x = 0; x <= w; x += 8) c.lineTo(x, top * m + wave(x, amp * m, k, p));
          c.lineTo(w, h); c.closePath(); c.fillStyle = fill; c.fill(); c.clip();
          speckle(c, w, h, 260, 14, 60, dots, r, 0.16); speckle(c, w, h, 3600, 0.8, 4, dots, r, 0.5); c.restore();
        };
        c.fillStyle = '#53351f'; c.fillRect(0, 0, w, h); speckle(c, w, h * 0.16, 1500, 0.8, 5, ['#2f1c10', '#7a5231', '#8d6a45'], r, 0.55);
        band(0.32, 0.03, 2, 1.2, ['#7d3218', '#c96a40', '#8f3d20', '#d98a5c'], '#a04c2d');
        band(1.28, 0.055, 1, 0.4, ['#a8683c', '#edc79a', '#c08150', '#f3dcb8'], '#cf9160');
        c.globalAlpha = 0.9;
        for (let i = 0; i < 150; i++) { const x = r() * w, y = (1.35 + r() * 0.95) * m, s = 5 + r() * 20; c.fillStyle = ['#f4e6cc', '#ead3ad', '#fff6e2'][(r() * 3) | 0]; c.beginPath(); c.ellipse(x, y, s, s * (0.5 + r() * 0.35), r() - 0.5, 0, TAU); c.fill(); }
        c.globalAlpha = 1;
        band(2.42, 0.05, 2, 2.1, ['#7c6a55', '#cdb897', '#8f7b62', '#dccbb0'], '#aa9474');
        c.strokeStyle = 'rgba(70,52,34,.5)'; c.lineWidth = 4;
        for (let i = 0; i < 46; i++) { const x = r() * w, y = (2.6 + r() * 0.75) * m, s = 34 + r() * 62; c.fillStyle = ['#b9a483', '#9d8a6d', '#c9b594'][(r() * 3) | 0]; c.beginPath(); for (let k = 0; k < 7; k++) { const a = k / 7 * TAU, q = s * (0.75 + 0.35 * r()); c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.55); } c.closePath(); c.fill(); c.stroke(); }
        c.strokeStyle = 'rgba(38,22,12,.55)';
        for (let i = 0; i < 90; i++) { let x = r() * w, y = 6; c.lineWidth = 1 + r() * 2.4; c.beginPath(); c.moveTo(x, y); const n = 3 + r() * 7; for (let k = 0; k < n; k++) { x += (r() - 0.5) * 22; y += 10 + r() * 15; c.lineTo(x, y); } c.stroke(); }
      });
      const cut = std(0xffffff, { map: strata, bumpMap: strata, bumpScale: 2, roughness: 0.96 });
      const skirt = (n, P, nx, nz) => {
        const pos = [], mor = [], nor = [], uv = [], idx = [];
        for (let i = 0; i <= n; i++) {
          const [x, z] = P(i / n), a = rawH(x, z), b = doneH(x, z), s = (nx ? z : x) / 8;
          pos.push(x, a, z, x, BASE, z); mor.push(x, b, z, x, BASE, z); nor.push(nx, 0, nz, nx, 0, nz); uv.push(s, 1, s, 1 - (b - BASE) / 3.4);
          if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 3, k, k + 3, k + 2); }
        }
        const s = new T.BufferGeometry(); s.setIndex(idx);
        for (const [k, a, q] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2]]) s.setAttribute(k, new T.Float32BufferAttribute(a, q));
        s.morphAttributes.position = [new T.Float32BufferAttribute(mor, 3)]; s.morphAttributes.normal = [new T.Float32BufferAttribute(nor, 3)];
        return add(mesh(s, cut));
      };
      const sides = [skirt(NX, t => [lerp(-8, 8, t), 6], 0, 1), skirt(NZ, t => [8, lerp(6, -6, t)], 1, 0), skirt(NZ, t => [-8, lerp(-6, 6, t)], -1, 0), skirt(NX, t => [lerp(8, -8, t), -6], 0, -1)];
      setters.push(s => { const k = ss(0.05, 0.9, s.dig); land.morphTargetInfluences[0] = k; sides.forEach(o => { o.morphTargetInfluences[0] = k; }); U.raw.value = 1 - k; });
      /* the table it stands on: only shadows are drawn, so any page colour shows through */
      const table = add(mesh(new T.PlaneGeometry(90, 90), new T.ShadowMaterial({ color: 0x1c0f04, opacity: 0.3 }), false)); table.rotation.x = -Math.PI / 2; table.position.y = BASE;
      const n = 128, a = new Uint8Array(n * n * 4);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = Math.abs((i + 0.5) / n - 0.5) * 30 - 8, z = Math.abs((j + 0.5) / n - 0.5) * 26 - 6, d = Math.hypot(Math.max(x, 0), Math.max(z, 0));
        a.set([28, 15, 4, 118 * Math.exp(-d * 0.95) * ss(7, 3, d)], (j * n + i) * 4);
      }
      const ct = new T.DataTexture(a, n, n); ct.magFilter = T.LinearFilter; ct.colorSpace = T.SRGBColorSpace; ct.needsUpdate = true;
      const contact = add(mesh(new T.PlaneGeometry(30, 26), new T.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, toneMapped: false }), false, false)); contact.rotation.x = -Math.PI / 2; contact.position.y = BASE + 0.01;
    }

    /* ---------- instanced parts that arrive one after another ---------- */
    function parts(geo, mat, items, key, o = {}) {
      const m = new T.InstancedMesh(geo, mat, items.length);
      m.castShadow = o.cast !== false; m.receiveShadow = true; m.frustumCulled = false;
      const M = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), p = new T.Vector3(), s = new T.Vector3(), c = new T.Color();
      items.forEach((it, i) => { if (it.c) m.setColorAt(i, c.set(it.c)); });
      let last = -1;
      setters.push(st => {
        const v = o.of ? o.of(st) : st[key];
        if (Math.abs(v - last) < 1e-4) return;
        last = v; let any = false;
        items.forEach((it, i) => {
          const k = clamp((v - it.t) / (it.d || 0.16)), b = easeBack(k), sc = it.s || [1, 1, 1];
          let y = it.y;
          if (k <= 0) s.set(1e-4, 1e-4, 1e-4);
          else {
            any = true;
            if (o.how === 'rise') s.set(sc[0], sc[1] * Math.max(b, 0.01), sc[2]);
            else if (o.how === 'grow') s.set(sc[0] * b, sc[1] * b, sc[2] * b);
            else { const g = Math.min(1, k * 5); s.set(sc[0] * g, sc[1] * g, sc[2] * g); y += (1 - k) * (1 - k) * (o.fall || 2.4); }
          }
          m.setMatrixAt(i, M.compose(p.set(it.x, y, it.z), q.setFromEuler(e.set(it.rx || 0, it.ry || 0, it.rz || 0)), s));
        });
        m.visible = any; m.instanceMatrix.needsUpdate = true;
      });
      return add(m);
    }
    /* whole groups that pop up at one point in a stage */
    const pop = (g, key, t, d = 0.16, of) => { add(g); setters.push(s => { const k = clamp(((of ? of(s) : s[key]) - t) / d); g.visible = k > 0; g.scale.setScalar(Math.max(1e-3, easeBack(k))); }); return g; };

    /* ---------- the house: here from day one ---------- */
    const dark = std(0x2b3533, { roughness: 0.5 });
    const glassMat = std(0x1b2a2c, { roughness: 0.07, metalness: 0.15, envMapIntensity: 1.5, emissive: 0xffffff, emissiveIntensity: 0 });
    {
      const h = add(new T.Group());
      const render = std(0xf4efe4, { roughness: 0.92, bumpMap: paveTex, bumpScale: 0.35 });
      const W = HOUSE.x1 - HOUSE.x0, D = HOUSE.z1 - HOUSE.z0, cx = (HOUSE.x0 + HOUSE.x1) / 2, cz = (HOUSE.z0 + HOUSE.z1) / 2;
      h.add(mesh(place(new T.BoxGeometry(W, 3.1, D), cx, 1.45, cz), render));
      h.add(mesh(place(new T.BoxGeometry(W + 0.05, 0.22, D + 0.05), cx, 0.05, cz), std(0x8b8478)));
      const roofMat = std(0x4a5a54, { roughness: 0.55, metalness: 0.25 });
      const roof = new T.Group(); roof.position.set(cx, 3.12, cz + 0.12); roof.rotation.x = 0.075; h.add(roof);
      roof.add(mesh(new T.BoxGeometry(W + 0.7, 0.1, D + 0.95), roofMat));
      const ribs = []; for (let x = -W / 2 - 0.3; x <= W / 2 + 0.31; x += 0.29) ribs.push(place(new T.BoxGeometry(0.05, 0.05, D + 0.95), x, 0.07, 0));
      roof.add(mesh(merge(ribs), roofMat));
      roof.add(mesh(place(new T.BoxGeometry(W + 0.74, 0.17, 0.12), 0, -0.05, (D + 0.95) / 2 + 0.05), std(0x35423e, { roughness: 0.5, metalness: 0.2 })));
      const frames = [], cells = [];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { frames.push(place(new T.BoxGeometry(1.0, 0.05, 0.62), 0.55 + i * 1.04, 0.16, -0.36 + j * 0.66)); cells.push(place(new T.BoxGeometry(0.95, 0.012, 0.57), 0.55 + i * 1.04, 0.192, -0.36 + j * 0.66)); }
      roof.add(mesh(merge(frames), std(0xcfd6d8, { roughness: 0.4, metalness: 0.6 }))); roof.add(mesh(merge(cells), std(0x14244a, { roughness: 0.16, metalness: 0.4 })));
      const room = tex(1024, 512, (g, w, hh) => {
        const a = g.createLinearGradient(0, 0, 0, hh); a.addColorStop(0, '#ffd08a'); a.addColorStop(0.7, '#ffb055'); a.addColorStop(1, '#8a4a1c'); g.fillStyle = a; g.fillRect(0, 0, w, hh);
        g.fillStyle = 'rgba(90,42,12,.85)'; g.fillRect(90, 330, 260, 90); g.fillRect(70, 290, 40, 130); g.fillRect(610, 360, 210, 14); g.fillRect(630, 370, 12, 90); g.fillRect(790, 370, 12, 90);
        g.strokeStyle = 'rgba(80,36,10,.9)'; g.lineWidth = 4; g.beginPath(); g.moveTo(715, 0); g.lineTo(715, 150); g.stroke();
        g.fillStyle = '#fff6df'; g.beginPath(); g.arc(715, 172, 34, 0, TAU); g.fill();
        g.fillStyle = 'rgba(110,56,18,.55)'; g.fillRect(400, 90, 130, 170);
      });
      glassMat.emissiveMap = room;
      const win = (x, y, w, hh, panes) => {
        const bars = [[0, hh / 2, w + 0.12, 0.08], [0, -hh / 2, w + 0.12, 0.08], [-w / 2, 0, 0.08, hh], [w / 2, 0, 0.08, hh]];
        for (let i = 1; i < panes; i++) bars.push([-w / 2 + (w * i) / panes, 0, 0.06, hh]);
        h.add(mesh(place(new T.PlaneGeometry(w, hh), x, y, HOUSE.z1 + 0.02), glassMat, false));
        h.add(mesh(merge(bars.map(b => place(new T.BoxGeometry(b[2], b[3], 0.1), x + b[0], y + b[1], HOUSE.z1 + 0.04))), dark));
      };
      win(-4.5, 1.2, 4.4, 2.25, 4); win(0.35, 1.55, 1.5, 1.1, 2);
      const batt = []; for (let x = 1.36; x < 2.12; x += 0.115) batt.push(place(new T.BoxGeometry(0.08, 2.75, 0.05), x, 1.52, HOUSE.z1 + 0.03));
      h.add(mesh(merge(batt), std(0xffffff, { map: wood, roughness: 0.7 })));
      h.add(mesh(merge([place(new T.CylinderGeometry(0.045, 0.045, 2.9, 8), -7.62, 1.5, HOUSE.z1 + 0.08), place(new T.BoxGeometry(0.2, 0.34, 0.1), -1.35, 1.35, HOUSE.z1 + 0.05)]), dark));
      /* back fence */
      const slats = [], posts = [];
      for (let y = 0.98; y < 2.62; y += 0.145) { slats.push(place(new T.BoxGeometry(4.62, 0.115, 0.03), 5.69, y, -5.86)); slats.push(place(new T.BoxGeometry(0.03, 0.115, 4.0), 7.95, y, -3.88)); }
      for (let y = 0.1; y < 2.62; y += 0.145) slats.push(place(new T.BoxGeometry(1.26, 0.115, 0.03), 2.75, y, -5.86));
      for (const [x, z, y] of [[3.4, -5.92, 0], [4.95, -5.92, 0.7], [6.45, -5.92, 0.7], [7.95, -5.92, 0.7], [7.98, -3.9, 0.7], [7.98, -1.88, 0.7], [2.16, -5.92, 0]]) posts.push(place(new T.BoxGeometry(0.09, 2.68 - y, 0.09), x, (2.68 + y) / 2, z));
      h.add(mesh(merge(slats), std(0xffffff, { map: woodPale, roughness: 0.8 }))); h.add(mesh(merge(posts), dark));
    }

    /* ---------- the block as you find it: dry grass, rubble, a tired clothesline ---------- */
    {
      const r = rng(31), items = [];
      while (items.length < (small ? 150 : 240)) {
        const x = -7.8 + r() * 15.6, z = -5.6 + r() * 11.4;
        if (x < HOUSE.x1 + 0.3 && z < HOUSE.z1 + 0.35) continue;
        if (fbm(x * 0.7 + 3, z * 0.7 + 8) < 0.44) continue;
        const s = 0.45 + r() * 0.75; items.push({ x, z, y: rawH(x, z) - 0.02, t: 0.12 + 0.5 * r(), ry: r() * TAU, s: [s, s * (0.7 + r() * 0.6), s], c: ['#e3c98a', '#d1b26a', '#c2a35c', '#a9a45a'][(r() * 4) | 0] });
      }
      const g = clumpGeo({ n: 16, h: 0.42, lean: 0.3, w: 0.03, base: '#8a6a35', tip: '#ffffff', seed: 4, segs: 2 });
      parts(g, bladeMaterial(U, 0.12), items, 'dig', { how: 'grow', cast: !small, of: s => 1 - s.dig });
      const junk = [];
      for (let i = 0; i < 17; i++) { const x = -5.9 + r() * 2.8, z = 2.6 + r() * 2.0; junk.push({ x, z, y: rawH(x, z) + 0.05, t: 0.2 + r() * 0.4, ry: r() * 3, rx: r() * 0.6, rz: r() * 0.5, c: ['#b5573a', '#a34a30', '#c9b9a2', '#c4694a'][(r() * 4) | 0] }); }
      parts(rbox(0.24, 0.09, 0.12, 0.012), std(0xffffff), junk, 'dig', { how: 'grow', of: s => 1 - s.dig });
      parts(rbox(1.5, 0.1, 1.2, 0.02), std(0xb9b1a4, { map: paveTex }), [{ x: -0.9, z: -2.1, y: 0.03, rz: 0.05, ry: 0.1, t: 0.3 }, { x: 0.75, z: -2.0, y: 0.05, rz: -0.07, ry: -0.08, t: 0.36 }, { x: -2.5, z: -2.2, y: 0.02, rx: 0.05, ry: 0.03, t: 0.4 }], 'dig', { how: 'grow', of: s => 1 - s.dig });
      const line = new T.Group(), arms = [place(new T.CylinderGeometry(0.035, 0.04, 2.3, 8), 0, 1.15, 0)];
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; arms.push(limb([[0, 1.75, 0], [Math.cos(a) * 0.75, 2.05, Math.sin(a) * 0.75], [Math.cos(a) * 1.45, 2.32, Math.sin(a) * 1.45]], 0.022, 0.018, 4, 6)); }
      for (const k of [0.45, 0.72, 1]) for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.4, b = a + Math.PI / 2, y = 1.75 + 0.57 * k, p = new T.Vector3(Math.cos(a) * 1.45 * k, y, Math.sin(a) * 1.45 * k), q = new T.Vector3(Math.cos(b) * 1.45 * k, y, Math.sin(b) * 1.45 * k), mid = p.clone().lerp(q, 0.5); mid.y -= 0.05;
        arms.push(limb([p.toArray(), mid.toArray(), q.toArray()], 0.008, 0.008, 6, 4));
      }
      line.add(mesh(merge(arms), std(0xaab3b2, { roughness: 0.45, metalness: 0.6 })));
      const wrap = new T.Group(); wrap.position.set(-3.4, rawH(-3.4, 2.4), 2.4); wrap.rotation.z = 0.13; wrap.rotation.x = -0.05; wrap.add(line);
      pop(wrap, 'dig', 0.55, 0.3, s => 1 - s.dig);
    }

    /* ---------- set-out: pegs, string lines, paint on the dirt, and the garden sketched in the air ---------- */
    {
      const paint = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, emissive: 0xffffff, emissiveIntensity: 0.25, transparent: true, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
      const ribbons = [];
      const ribbon = (pts, w) => {
        const pos = [], idx = [];
        pts.forEach(([x, z], i) => {
          const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L * w / 2, nz = (b[0] - a[0]) / L * w / 2;
          pos.push(x + nx, rawH(x + nx, z + nz) + 0.035, z + nz, x - nx, rawH(x - nx, z - nz) + 0.035, z - nz);
          if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); }
        });
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
        const m = add(mesh(g, paint, false)); ribbons.push([m, idx.length]);
      };
      const run = pts => { const c = new T.CurvePath(); for (let i = 1; i < pts.length; i++) c.add(new T.LineCurve3(new T.Vector3(pts[i - 1][0], 0, pts[i - 1][1]), new T.Vector3(pts[i][0], 0, pts[i][1]))); return c.getSpacedPoints(Math.ceil(c.getLength() / 0.12)).map(v => [v.x, v.z]); };
      ribbon(run(LAWN.concat([LAWN[0]])), 0.075);
      ribbon(run([[-7.6, -3.1], [-7.6, 0], [-1.2, 0], [-1.2, -1.6], [2.2, -1.6]]), 0.075);
      ribbon(run([[3.4, -5.7], ...arc(1.4), [7.9, 1.6]]), 0.075);
      ribbon(run(Array.from({ length: 41 }, (_, i) => [6.4 + 1.15 * Math.cos(i / 40 * TAU), -3.3 + 1.15 * Math.sin(i / 40 * TAU)])), 0.06);
      const word = (t, x, z, w, ry = 0) => {
        const map = tex(512, 160, g => { g.fillStyle = '#fff'; g.font = '800 128px Archivo, "Arial Black", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 256, 86); });
        const g = new T.PlaneGeometry(w, w * 160 / 512, 26, 8); g.rotateX(-Math.PI / 2); g.rotateY(ry); g.translate(x, 0, z);
        const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, rawH(p.getX(i), p.getZ(i)) + 0.035); g.computeVertexNormals();
        const m = paint.clone(); m.map = map; m.emissiveMap = map; m.alphaTest = 0.35;
        const o = add(mesh(g, m, false)); setters.push(s => { const k = ss(0.55, 0.8, s.setout) * (1 - ss(0.1, 0.5, s.dig)); o.visible = k > 0.01; m.opacity = k; });
      };
      word('LAWN', 0.6, 2.9, 2.9); word('PATIO', -4.4, -1.35, 2.7); word('WALL', 5.9, 2.45, 1.7); word('TREE', 6.4, -3.25, 1.5);
      setters.push(s => { const k = 1 - ss(0.1, 0.5, s.dig), v = ss(0.05, 0.75, s.setout); paint.opacity = k; ribbons.forEach(([m, n]) => { m.visible = v > 0.01 && k > 0.01; m.geometry.setDrawRange(0, Math.floor(n * v / 6) * 6); }); });

      const pegs = [[-7.6, 0.35], [-1.0, 0.35], [-1.0, -1.35], [2.35, -1.35], [3.15, -4.2], [3.15, 0.6], [4.2, 1.85], [7.85, 1.85], [-6.2, 3.3], [-0.6, 5.75], [5.6, 5.75], [7.8, 4.1]];
      const strings = [[0, 1], [1, 2], [2, 3], [4, 5], [5, 6], [6, 7], [8, 9], [9, 10], [10, 11]];
      const inst = (geo, mat, n) => { const m = add(new T.InstancedMesh(geo, mat, n)); m.castShadow = true; m.frustumCulled = false; return m; };
      const peg = inst(merge([tint(place(new T.BoxGeometry(0.06, 0.62, 0.06), 0, 0.2, 0).toNonIndexed(), '#d9a868'), tint(place(new T.BoxGeometry(0.075, 0.13, 0.075), 0, 0.42, 0).toNonIndexed(), '#ff2f7e')]), std(0xffffff, { vertexColors: true }), pegs.length);
      const str = inst(new T.CylinderGeometry(0.016, 0.016, 1, 5), new T.MeshStandardMaterial({ color: 0xff2f7e, emissive: 0xff2f7e, emissiveIntensity: 0.45 }), strings.length);
      const M = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), one = new T.Vector3(1, 1, 1), nil = new T.Vector3(1e-4, 1e-4, 1e-4);
      setters.push(s => {
        const out = Math.max(s.keep || 0, 1 - ss(0, 0.16, s.build)), land = ss(0.05, 0.9, s.dig);
        peg.visible = str.visible = s.setout > 0.01 && out > 0.01; if (!peg.visible) return;
        const tops = pegs.map(([x, z], i) => {
          const k = easeBack(clamp((s.setout - i * 0.035) / 0.16)) * out, y = lerp(rawH(x, z), doneH(x, z), land);
          peg.setMatrixAt(i, M.compose(new T.Vector3(x, y - 0.3 * (1 - k), z), q.identity(), k > 0.01 ? one : nil)); return new T.Vector3(x, y + 0.42, z);
        });
        strings.forEach(([a, b], i) => {
          const k = clamp((s.setout - 0.3 - i * 0.05) / 0.16) * out, A = tops[a], B = A.clone().lerp(tops[b], Math.max(k, 1e-3)), d = B.clone().sub(A), L = d.length();
          str.setMatrixAt(i, M.compose(A.clone().lerp(B, 0.5), q.setFromUnitVectors(up, d.normalize()), k > 0.01 ? new T.Vector3(1, L, 1) : nil));
        });
        peg.instanceMatrix.needsUpdate = str.instanceMatrix.needsUpdate = true;
      });

      const segs = [], ink = new T.MeshBasicMaterial({ color: opt.ink || 0x12352a, transparent: true, toneMapped: false }); scene.userData.ink = ink;
      const seg = (a, b, r = 0.022) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), g = new T.CylinderGeometry(r, r, d.length(), 5); g.applyMatrix4(new T.Matrix4().compose(A.lerp(B, 0.5), new T.Quaternion().setFromUnitVectors(up, d.normalize()), one)); segs.push(g); };
      for (const x of [-7.35, -4.3, -1.25]) seg([x, 0, -0.12], [x, 2.55, -0.12]);
      seg([-7.6, 2.6, -0.12], [-1, 2.6, -0.12]); seg([-7.6, 2.6, -3.2], [-1, 2.6, -3.2]);
      for (let x = -7.6; x <= -0.9; x += 1.1) seg([x, 2.6, -3.2], [x, 2.6, -0.12]);
      const wallRun = [[3.4, -5.7], [3.4, -3], [3.4, -1], ...arc(1.4, 6), [8, 1.6]]; for (let i = 1; i < wallRun.length; i++) seg([wallRun[i - 1][0], 1.35, wallRun[i - 1][1]], [wallRun[i][0], 1.35, wallRun[i][1]]);
      seg([6.4, 0.9, -3.3], [6.4, 3.2, -3.3]);
      for (const [y, r] of [[3.2, 1.7], [4.1, 2.3], [5.0, 1.3]]) for (let i = 0; i < 28; i++) { const a = i / 28 * TAU, b = (i + 1) / 28 * TAU; seg([6.4 + r * Math.cos(a), y, -3.3 + r * Math.sin(a)], [6.4 + r * Math.cos(b), y, -3.3 + r * Math.sin(b)]); }
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; seg([6.4 + 1.7 * Math.cos(a), 3.2, -3.3 + 1.7 * Math.sin(a)], [6.4 + 2.3 * Math.cos(a), 4.1, -3.3 + 2.3 * Math.sin(a)]); seg([6.4 + 2.3 * Math.cos(a), 4.1, -3.3 + 2.3 * Math.sin(a)], [6.4 + 1.3 * Math.cos(a), 5, -3.3 + 1.3 * Math.sin(a)]); }
      const g = merge(segs), n = g.attributes.position.count, ghost = add(mesh(g, ink, false, false));
      setters.push(s => { const v = ss(0.35, 1, s.setout), k = 1 - ss(0.15, 0.55, s.dig); ghost.visible = v > 0.01 && k > 0.01; ink.opacity = k * 0.9; g.setDrawRange(0, Math.floor(n * v / 3) * 3); });
    }

    /* ---------- earthmoving: mini digger and spoil heap ---------- */
    const digger = new T.Group();
    {
      const yel = std(0xf2b012, { roughness: 0.42 }), blk = std(0x23282a, { roughness: 0.6 }), steel = std(0x8d9698, { roughness: 0.4, metalness: 0.5 }), glass = std(0x223238, { roughness: 0.08, metalness: 0.2, envMapIntensity: 1.6 });
      const under = [], wheels = [];
      for (const z of [-0.52, 0.52]) {
        const s = new T.Shape(); s.absarc(-0.72, 0, 0.24, Math.PI / 2, Math.PI * 1.5, false); s.absarc(0.72, 0, 0.24, -Math.PI / 2, Math.PI / 2, false);
        under.push(place(new T.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1, curveSegments: 8 }), 0, 0.26, z - 0.15));
        for (let i = -9; i <= 9; i++) for (const y of [0.015, 0.505]) under.push(place(new T.BoxGeometry(0.045, 0.035, 0.36), i * 0.08, y, z));
        for (const x of [-0.72, -0.25, 0.25, 0.72]) wheels.push(place(new T.CylinderGeometry(0.13, 0.13, 0.35, 12), x, 0.26, z, Math.PI / 2));
      }
      digger.add(mesh(merge(under), blk), mesh(merge(wheels), steel), mesh(merge([rbox(1.0, 0.18, 0.8, 0.04), place(rbox(0.09, 0.34, 1.34, 0.03), 1.12, -0.12, 0), place(rbox(0.5, 0.08, 0.1, 0.02), 0.85, -0.08, 0.3), place(rbox(0.5, 0.08, 0.1, 0.02), 0.85, -0.08, -0.3)].map(g => place(g, 0, 0.42, 0))), blk));
      const top = new T.Group(); top.position.y = 0.55; digger.add(top);
      const body = new T.Shape(); body.moveTo(-0.95, -0.55); body.quadraticCurveTo(-1.12, 0, -0.95, 0.55); body.lineTo(0.55, 0.62); body.lineTo(0.62, -0.55); body.closePath();
      const bg = new T.ExtrudeGeometry(body, { depth: 0.42, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2, curveSegments: 8 }); bg.rotateX(-Math.PI / 2);
      top.add(mesh(merge([bg, place(rbox(0.62, 0.34, 1.1, 0.07, 2), -0.68, 0.6, 0)]), yel));
      top.add(mesh(place(new T.CylinderGeometry(0.04, 0.05, 0.42, 8), -0.75, 0.95, -0.35), blk));
      const cab = new T.Group(); cab.position.set(0.05, 0.46, -0.24); top.add(cab);
      cab.add(mesh(place(rbox(0.82, 1.0, 0.66, 0.05), 0, 0.52, 0), glass), mesh(place(rbox(0.96, 0.09, 0.78, 0.04), 0, 1.07, 0), yel), mesh(merge([[-0.41, -0.33], [0.41, -0.33], [-0.41, 0.33], [0.41, 0.33]].map(([x, z]) => place(new T.BoxGeometry(0.06, 1.02, 0.06), x, 0.52, z))), blk));
      const boom = new T.Group(); boom.position.set(0.62, 0.3, 0.2); top.add(boom);
      boom.add(mesh(limb([[0, 0, 0], [0.42, 0.72, 0], [1.0, 1.12, 0], [1.62, 1.16, 0]], 0.14, 0.1, 10, 6), yel), mesh(limb([[0.12, -0.04, 0], [0.75, 0.72, 0]], 0.04, 0.04, 2, 7), steel));
      const stick = new T.Group(); stick.position.set(1.62, 1.16, 0); boom.add(stick);
      stick.add(mesh(limb([[-0.14, 0.16, 0], [0.1, -0.3, 0], [0.3, -1.12, 0]], 0.11, 0.075, 8, 6), yel), mesh(limb([[-0.5, 0.12, 0], [-0.08, 0.17, 0]], 0.036, 0.036, 2, 7), steel));
      const bucket = new T.Group(); bucket.position.set(0.3, -1.12, 0); stick.add(bucket);
      const bs = new T.Shape(); bs.moveTo(-0.08, 0.06); bs.quadraticCurveTo(0.34, 0.0, 0.3, -0.4); bs.lineTo(-0.18, -0.42); bs.quadraticCurveTo(0.12, -0.18, -0.08, 0.06);
      const teeth = [-0.18, -0.06, 0.06, 0.18].map(z => place(new T.ConeGeometry(0.035, 0.14, 4), -0.22, -0.43, z, 0, 0, Math.PI / 2 + 0.1));
      bucket.add(mesh(merge([place(new T.ExtrudeGeometry(bs, { depth: 0.46, bevelEnabled: false, curveSegments: 7 }), 0, 0, -0.23), ...teeth]), blk));
      digger.userData = { top, boom, stick, bucket };
      digger.scale.setScalar(1.12);
      const wrap = new T.Group(); wrap.add(digger); add(wrap);
      const spoil = std(0xffffff, { map: grain('#8a4a2b', ['#6b3519', '#b06a40', '#54280f', '#c98a5c', '#9c5230'], 5), roughness: 1 });
      const heap = add(mesh(boulder(1.55, 4, 0.95), spoil)); heap.position.set(-3.7, -0.15, 2.45);
      const heap2 = add(mesh(boulder(0.95, 9, 0.9), spoil)); heap2.position.set(-2.35, -0.12, 3.35);
      setters.push(s => {
        const k = clamp(s.digger * 1.0); wrap.visible = k > 0.01;
        wrap.position.set(lerp(0.6, 1.15, k), -0.03 + (1 - ss(0.05, 0.9, s.dig)) * (rawH(1.1, 2.7) + 0.05), lerp(4.6, 2.75, ss(0, 1, k))); wrap.rotation.y = lerp(1.2, 0.16, ss(0, 1, k)); wrap.scale.setScalar(Math.max(1e-3, easeBack(clamp(k * 2.2))));
        const h = k * ss(0.2, 0.95, s.dig); heap.visible = heap2.visible = h > 0.01; heap.scale.setScalar(Math.max(1e-3, h)); heap2.scale.setScalar(Math.max(1e-3, h));
      });
    }
    function digPose(t) {
      const u = digger.userData, c = (t * 0.13) % 1, reach = ss(0, 0.22, c) - ss(0.3, 0.5, c), swing = ss(0.46, 0.66, c) - ss(0.8, 1, c);
      u.top.rotation.y = lerp(0.12, -2.05, swing); u.boom.rotation.z = lerp(0.16, -0.36, reach); u.stick.rotation.z = lerp(-0.12, 0.42, reach) + 0.25 * swing; u.bucket.rotation.z = lerp(0.1, 0.5, reach) - 1.1 * (ss(0.24, 0.4, c) - ss(0.66, 0.78, c));
    }

    /* ---------- irrigation ---------- */
    const HEADS = [[-5.75, 0.7, 0, Math.PI / 2], [2.3, 0.7, Math.PI / 2, Math.PI], [7.6, 3.35, Math.PI / 2 + 0.25, Math.PI + 0.2], [-1.0, 5.6, Math.PI, TAU], [4.9, 5.6, Math.PI, TAU]];
    {
      const runs = [[[2.3, -3.25], [2.3, 3.35], [7.6, 3.35]], [[2.3, 0.7], [-5.75, 0.7]], [[-1.0, 0.7], [-1.0, 5.6], [4.9, 5.6]]];
      const blue = std(0x1583d6, { roughness: 0.35 }), brown = std(0x2b2320, { roughness: 0.6 });
      const tube = (pts, r, step, y = 0.03) => {
        const c = new T.CurvePath(), list = []; for (let i = 1; i < pts.length; i++) c.add(new T.LineCurve3(new T.Vector3(pts[i - 1][0], 0, pts[i - 1][1]), new T.Vector3(pts[i][0], 0, pts[i][1])));
        const n = Math.ceil(c.getLength() / step), P = c.getSpacedPoints(n);
        for (let i = 1; i <= n; i++) { const a = P[i - 1], b = P[i], L = a.distanceTo(b), g = new T.CylinderGeometry(r, r, L + r, 9); g.rotateZ(Math.PI / 2); list.push(place(g, (a.x + b.x) / 2, y, (a.z + b.z) / 2, 0, -Math.atan2(b.z - a.z, b.x - a.x), 0)); }
        return merge(list);
      };
      const grow = (g, m, a, b, cast = true) => { const o = add(mesh(g, m, cast)), n = g.attributes.position.count; setters.push(s => { const v = clamp((s.pipes - a) / (b - a)); const sunk = ss(0, 0.2, s.build); o.visible = v > 0 && sunk < 1; o.position.y = -0.22 * sunk; g.setDrawRange(0, Math.floor(n * v / 3) * 3); }); };
      const trench = std(0x4a2816, { roughness: 1 });
      runs.forEach((p, i) => { const a = i * 0.16, b = a + 0.42; grow(tube(p, 0.062, 0.2, 0.035), blue, a, b); const t = tube(p, 0.17, 0.2, 0); t.scale(1, 0.06, 1); t.translate(0, -0.018, 0); grow(t, trench, Math.max(0, a - 0.06), b - 0.04, false); });
      grow(tube(curve([[-5.75, 0.7], [-7.0, 1.5], [-7.1, 3.2], [-6.1, 4.5], [-4.2, 5.35], [-2.2, 5.75]], 50), 0.03, 0.14, 0.01), brown, 0.35, 0.85);
      parts(merge([place(new T.CylinderGeometry(0.075, 0.09, 0.2, 12), 0, 0.02, 0), place(new T.CylinderGeometry(0.04, 0.04, 0.2, 10), 0, 0.2, 0), place(new T.CylinderGeometry(0.055, 0.05, 0.05, 10), 0, 0.31, 0)]), std(0x20292b, { roughness: 0.4 }), HEADS.map(([x, z], i) => ({ x, z, y: 0, t: 0.55 + i * 0.06 })), 'pipes', { how: 'rise' }).name = 'heads';
      setters.push(s => { scene.getObjectByName('heads').position.y = -0.27 * (1 - s.spray) * ss(0, 0.2, s.build); });
      /* spray: droplets on ballistic paths, in slowly turning streams */
      const per = small ? 700 : 1500, N = per * HEADS.length, p = new Float32Array(N * 3), a = new Float32Array(N * 4), r = rng(5);
      for (let i = 0; i < N; i++) { const h = HEADS[(i / per) | 0]; p.set([h[0], 0.34, h[1]], i * 3); a.set([h[2] + (h[3] - h[2]) * (((r() * 9) | 0) + 0.5) / 9 + (r() - 0.5) * 0.07, 0.55 + 0.45 * r(), r(), r()], i * 4); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('a', new T.BufferAttribute(a, 4));
      const m = new T.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { uTime: U.time, uK: U.spray, uPx: U.px },
        vertexShader: `attribute vec4 a; uniform float uTime, uK, uPx; varying float vA; void main(){
          float u = fract( uTime * .62 + a.z ), th = a.x + .09 * sin( uTime * .7 + a.y * 3. ), R = 3.1 * a.y * uK;
          vec3 q = position + vec3( cos( th ) * R * u, 4. * 1.05 * uK * u * ( 1. - u ) * ( .6 + .4 * a.y ) - .3 * u, sin( th ) * R * u );
          q.xz += ( a.w - .5 ) * .16 * u; vA = uK * ( 1. - .55 * u ) * smoothstep( 0., .04, u );
          vec4 mv = modelViewMatrix * vec4( q, 1. ); gl_Position = projectionMatrix * mv; gl_PointSize = uPx * ( .6 + .6 * a.w ) * ( 1. + .5 * u ) / -mv.z; }`,
        fragmentShader: 'varying float vA; void main(){ float d = length( gl_PointCoord - .5 ); if( d > .5 ) discard; gl_FragColor = vec4( .93, .98, 1., vA * .85 * smoothstep( .5, .15, d ) ); }'
      });
      const pts = add(new T.Points(g, m)); pts.frustumCulled = false; pts.renderOrder = 5;
      setters.push(s => { U.spray.value = s.spray; pts.visible = s.spray > 0.01; });
    }

    /* ---------- construction ---------- */
    const WALL_LEN = 6.1 + WR * Math.PI / 2 + 3.2;
    const wallAt = s => {
      if (s < 6.1) return [WX, -5.9 + s, -Math.PI / 2];
      s -= 6.1; const L = WR * Math.PI / 2;
      if (s < L) { const a = Math.PI - s / WR; return [WX + WR + WR * Math.cos(a), WZ - WR + WR * Math.sin(a), Math.atan2(Math.cos(a), Math.sin(a))]; }
      return [WX + WR + s - L, WZ, 0];
    };
    {
      const r = rng(17), stone = std(0xffffff, { map: stoneTex, bumpMap: stoneTex, bumpScale: 0.9, roughness: 0.92 });
      const tones = ['#f3dcae', '#e2bf88', '#d9ae76', '#efd2a0', '#cf9f6a', '#f6e4bd'];
      const blocks = [];
      for (let c = 0; c < 3; c++) for (let s = (c % 2) * 0.31 + 0.02; s < WALL_LEN - 0.12; s += 0.62) { const [x, z, a] = wallAt(s + 0.27); blocks.push({ x: x + (r() - 0.5) * 0.02, z: z + (r() - 0.5) * 0.02, y: 0.1 + c * 0.29, ry: a, s: [0.985 + r() * 0.02, 1, 0.94 + r() * 0.1], c: tones[(r() * 6) | 0], t: 0.02 + c * 0.1 + s / WALL_LEN * 0.16, d: 0.13 }); }
      parts(rbox(0.6, 0.275, 0.34, 0.03), stone, blocks, 'build');
      const caps = []; for (let s = 0.02; s < WALL_LEN - 0.2; s += 0.72) { const [x, z, a] = wallAt(s + 0.35); caps.push({ x, z, y: 0.945, ry: a, t: 0.36 + s / WALL_LEN * 0.1, d: 0.12, c: r() < 0.5 ? '#fff4da' : '#f4e6c8' }); }
      parts(rbox(0.71, 0.08, 0.44, 0.02), stone, caps, 'build');
      parts(rbox(1, 1, 1.42, 0.03), stone, [[2.2, 0.3], [2.6, 0.6], [3.0, 0.9]].map(([x, h], i) => ({ x: (x + 3.3) / 2, z: -2.4, y: h / 2 - 0.03, s: [3.3 - x, h, 1], t: 0.34 + i * 0.05, c: '#fbe9c6' })), 'build');
      /* paving */
      const pav = ground(std(0xffffff, { map: paveTex, bumpMap: paveTex, bumpScale: 0.35, roughness: 0.8 }), 'pave');
      const flags = []; const tone = () => ['#fffaf0', '#f3ecdd', '#e9e0cd', '#f9f2e4', '#ddd3bf'][(r() * 5) | 0];
      for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) flags.push({ x: -7.2 + i * 0.8, z: -2.8 + j * 0.8, y: 0.0, t: 0.3 + (i + j) * 0.022, d: 0.12, c: tone(), ry: (r() - 0.5) * 0.008 });
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) flags.push({ x: -0.775 + i * 0.85, z: -2.8 + j * 0.8, y: 0, s: [1.06, 1, 1], t: 0.52 + (i + j) * 0.022, d: 0.12, c: tone() });
      parts(rbox(0.765, 0.09, 0.765, 0.018), pav, flags, 'build', { fall: 1.6 });
      /* pergola */
      const timber = std(0xffffff, { map: wood, roughness: 0.68 });
      parts(rbox(0.13, 2.56, 0.13, 0.015), timber, [-7.35, -4.3, -1.25].map((x, i) => ({ x, z: -0.12, y: 1.28, t: 0.5 + i * 0.03 })), 'build', { fall: 3 });
      const bars = [{ x: -4.3, z: -0.12, y: 2.64, s: [6.75, 0.2, 0.09], t: 0.6 }, { x: -4.3, z: -3.22, y: 2.6, s: [6.75, 0.18, 0.06], t: 0.58 }];
      for (let i = 0; i < 12; i++) bars.push({ x: -7.4 + i * 0.564, z: -1.5, y: 2.82, s: [0.05, 0.16, 3.6], t: 0.63 + i * 0.006 });
      for (let i = 0; i < 20; i++) bars.push({ x: -4.3, z: -3.12 + i * 0.178, y: 2.925, s: [6.7, 0.035, 0.075], t: 0.68 + i * 0.006 });
      parts(new T.BoxGeometry(1, 1, 1), timber, bars.map(b => ({ d: 0.14, ...b })), 'build', { fall: 2 });
      /* gravel on the upper level and beside the house */
      const grav = ground(std(0xffffff, { map: gravelTex, bumpMap: gravelTex, bumpScale: 1.4, roughness: 0.95 }), 'gravel');
      const flat = (poly, y, m, key, a, b, th = 0.05) => { const o = add(mesh(place(slab(poly, th), 0, y, 0), m, false)); const p = o.geometry.attributes.uv; for (let i = 0; i < p.count; i++) p.setXY(i, p.getX(i) / 1.5, p.getY(i) / 1.5); setters.push(s => { const k = ss(a, b, s[key]); o.visible = k > 0; o.position.y = -0.12 * (1 - k); }); };
      flat(GRAVEL, TOP - 0.055, grav, 'build', 0.5, 0.62); flat([[2.12, -5.9], [3.22, -5.9], [3.22, -3.22], [2.12, -3.22]], -0.03, grav, 'build', 0.5, 0.62);
      const mulch = ground(std(0xffffff, { map: mulchTex, bumpMap: mulchTex, bumpScale: 1.6, roughness: 1 }), 'mulch');
      BEDS.forEach(b => flat(b, -0.035, mulch, 'plants', 0, 0.25)); flat(UPPER, TOP - 0.068, mulch, 'plants', 0, 0.25, 0.04);
      const edge = std(0x7c4327, { roughness: 0.6, metalness: 0.35 });
      const rim = mesh(merge([edging(LEFT, 0.12), edging(FOOT.concat([[8, 3.0]]), 0.12), edging(RIGHT, 0.12)]), edge); rim.position.y = -0.02; add(rim); setters.push(s => { const k = ss(0.66, 0.8, s.build); rim.visible = k > 0; rim.scale.y = Math.max(k, 0.01); });

      /* water feature: a blade of water out of the wall into a stone trough */
      const basin = new T.Group();
      basin.add(mesh(merge([[0, 0.98, 2.0, 0.14], [0, 0.06, 2.0, 0.14]].map(([x, z, w, d]) => place(rbox(w, 0.44, d, 0.02), x, 0.16, z)).concat([[-0.93, 0.52], [0.93, 0.52]].map(([x, z]) => place(rbox(0.14, 0.44, 1.05, 0.02), x, 0.16, z)))), std(0xfff3dc, { map: paveTex, roughness: 0.75 })));
      basin.add(mesh(place(new T.BoxGeometry(1.15, 0.05, 0.3), 0, 0.77, 0.04), std(0xb9c4c6, { roughness: 0.25, metalness: 0.8 })));
      const water = mesh(place(new T.PlaneGeometry(1.76, 0.86), 0, 0.3, 0.52, -Math.PI / 2), ground(std(0x2a8f9c, { roughness: 0.06, metalness: 0.1, envMapIntensity: 1.3 }), 'water'), false); basin.add(water);
      const fall = new T.PlaneGeometry(1.08, 1, 10, 12), fp = fall.attributes.position;
      for (let i = 0; i < fp.count; i++) { const v = 0.5 - fp.getY(i); fp.setXYZ(i, fp.getX(i) * (1 - 0.12 * v), 0.76 - 0.47 * v * (0.35 + 0.65 * v), 0.17 + 0.17 * Math.sqrt(v)); }
      const sheet = new T.Mesh(fall, new T.ShaderMaterial({
        transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uTime: U.time, uDusk: U.dusk },
        vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
        fragmentShader: `varying vec2 v; uniform float uTime, uDusk; float n( float x ){ return fract( sin( x * 91.7 ) * 4375.5 ); } float s( float x ){ float i = floor( x ), f = fract( x ); return mix( n( i ), n( i + 1. ), f * f * ( 3. - 2. * f ) ); }
          void main(){ float a = .42 + .35 * s( v.x * 46. ) + .3 * s( v.x * 17. + 3. ) * s( v.y * 7. + uTime * 5. + s( v.x * 30. ) * 4. ); a += .5 * smoothstep( .16, 0., v.y );
            gl_FragColor = vec4( mix( vec3( .8, .94, .98 ), vec3( .62, .72, .98 ), uDusk ), clamp( a, 0., .95 ) * smoothstep( 0., .03, v.x ) * smoothstep( 1., .97, v.x ) );
            #include <colorspace_fragment>
          }`
      })); basin.add(sheet);
      const foam = new T.Mesh(place(new T.PlaneGeometry(1.2, 0.34), 0, 0.306, 0.38, -Math.PI / 2), new T.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { uTime: U.time },
        vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
        fragmentShader: 'varying vec2 v; uniform float uTime; void main(){ float d = abs( v.y - .55 ) * 2., r = .5 + .5 * sin( v.x * 60. + sin( uTime * 9. + v.x * 23. ) * 2. ) * sin( v.y * 34. - uTime * 11. ); gl_FragColor = vec4( vec3( .95, .99, 1. ), ( 1. - smoothstep( .1, 1., d ) ) * ( .35 + .5 * r ) * smoothstep( 0., .08, v.x ) * smoothstep( 1., .92, v.x ) ); }'
      })); basin.add(foam);
      basin.position.set(6, 0, 1.77); pop(basin, 'build', 0.55);

      /* furniture */
      const cloth = std(0xf3efe6, { roughness: 0.95 }), cushion = std(0x7257c9, { roughness: 0.9 });
      const table = new T.Group(); table.position.set(-5.6, 0.045, -1.55);
      table.add(mesh(merge([place(rbox(2.0, 0.06, 0.86, 0.02), 0, 0.74, 0), place(rbox(1.8, 0.05, 0.32, 0.015), 0, 0.44, 0.74), place(rbox(1.8, 0.05, 0.32, 0.015), 0, 0.44, -0.74)]), timber));
      table.add(mesh(merge([[-0.82, 0], [0.82, 0]].map(([x]) => place(new T.BoxGeometry(0.06, 0.72, 0.7), x, 0.36, 0)).concat([-0.74, 0.74].flatMap(z => [-0.75, 0.75].map(x => place(new T.BoxGeometry(0.05, 0.42, 0.26), x, 0.21, z))))), dark));
      table.add(mesh(place(new T.CylinderGeometry(0.2, 0.12, 0.1, 16), 0.1, 0.82, 0), std(0x2f6f63, { roughness: 0.3 })), mesh(merge([[0.04, 0.05], [0.16, -0.02], [0.08, -0.08], [0.1, 0.01]].map(([x, z], i) => place(new T.SphereGeometry(0.062, 10, 8), x, 0.88 + (i === 3 ? 0.05 : 0), z))), std(0xf6c829, { roughness: 0.55 })));
      pop(table, 'build', 0.82);
      for (const [x, z, a] of [[-2.35, -2.25, 0.5], [-1.95, -0.95, 1.15]]) {
        const c = new T.Group(); c.position.set(x, 0.045, z); c.rotation.y = -a;
        c.add(mesh(merge([place(rbox(0.8, 0.16, 0.78, 0.06, 2), 0, 0.38, 0), place(rbox(0.16, 0.52, 0.78, 0.06, 2), 0.36, 0.62, 0, 0, 0, -0.16)]), cloth), mesh(merge([place(rbox(0.86, 0.07, 0.07, 0.02), 0, 0.6, 0.42), place(rbox(0.86, 0.07, 0.07, 0.02), 0, 0.6, -0.42), ...[[-0.38, 0.42], [0.38, 0.42], [-0.38, -0.42], [0.38, -0.42]].map(([u, v]) => place(new T.BoxGeometry(0.06, 0.6, 0.06), u, 0.3, v)), place(rbox(0.86, 0.06, 0.86, 0.02), 0, 0.27, 0)]), timber), mesh(place(rbox(0.13, 0.34, 0.36, 0.06, 2), 0.22, 0.62, 0, 0, 0, -0.3), cushion));
        pop(c, 'build', 0.85);
      }
      const seat = new T.Group(); seat.position.set(5.95, TOP, -1.0); seat.rotation.y = 0.75;
      seat.add(mesh(merge([0, 1, 2, 3].map(i => place(rbox(1.7, 0.05, 0.11, 0.015), 0, 0.44, -0.18 + i * 0.125)).concat([0, 1, 2].map(i => place(rbox(1.7, 0.1, 0.035, 0.012), 0, 0.6 + i * 0.13, -0.27 - i * 0.03, -0.18)))), timber), mesh(merge([-0.72, 0.72].flatMap(x => [place(new T.BoxGeometry(0.05, 0.44, 0.46), x, 0.22, 0), place(new T.BoxGeometry(0.05, 0.5, 0.05), x, 0.66, -0.29, -0.18)])), dark));
      pop(seat, 'build', 0.84);
      const fire = new T.Group(); fire.position.set(4.95, TOP, -0.2);
      fire.add(mesh(new T.LatheGeometry([[0.1, 0], [0.28, 0.02], [0.44, 0.16], [0.5, 0.32], [0.47, 0.32], [0.38, 0.2], [0.02, 0.14]].map(p => new T.Vector2(...p)), 28), edge));
      fire.add(mesh(merge([0, 1, 2, 3].map(i => place(new T.CylinderGeometry(0.045, 0.05, 0.5, 7), 0, 0.27 + (i % 2) * 0.06, 0, Math.PI / 2, 0, i * 0.8))), std(0x4a3222)));
      const flame = new T.Mesh(new T.ConeGeometry(0.2, 0.62, 10, 6, true), new T.ShaderMaterial({
        transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uTime: U.time, uK: U.dusk },
        vertexShader: 'uniform float uTime; varying float h; void main(){ h = position.y / .62 + .5; vec3 p = position; p.x += h * .07 * sin( uTime * 9. + h * 6. ); p.z += h * .06 * cos( uTime * 7.3 + h * 5. ); gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1. ); }',
        fragmentShader: 'varying float h; uniform float uK; void main(){ gl_FragColor = vec4( mix( vec3( 1., .62, .16 ), vec3( 1., .2, .04 ), h ), uK * ( 1. - h ) * .75 ); }'
      })); flame.position.y = 0.55; fire.add(flame); setters.push(s => { flame.visible = s.dusk > 0.05; });
      pop(fire, 'build', 0.86);
    }

    /* ---------- lawn: turf unrolls strip by strip, then the blades stand up ---------- */
    {
      const g = slab(LAWN, 0.085), p = g.attributes.uv; for (let i = 0; i < p.count; i++) p.setXY(i, p.getX(i) / 1.3, p.getY(i) / 1.3);
      const turfTex = grain('#5f9a2f', ['#3f7a1e', '#86bd46', '#2f6416', '#a2cf5c'], 41, 8000, 2.6);
      const turf = add(mesh(g, ground(std(0xffffff, { map: turfTex, roughness: 0.95 }), 'turf', `
        if( turfAt( vW.xz ) > uLawn ) discard;
        diffuseColor.rgb *= ( mod( floor( ( vW.z - ${Z_LAWN.toFixed(2)} ) / ${STRIP.toFixed(2)} ), 2. ) < .5 ? .74 : 1. ) * ( vW.y < .03 ? vec3( .55, .4, .28 ) : vec3( 1. ) );`), false));
      turf.position.y = -0.03;
      setters.push(s => { turf.visible = s.lawn > 0; U.lawn.value = s.lawn; });
      /* the rolls themselves */
      const end = tex(128, 128, c => { c.fillStyle = '#6a4326'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#6fae34'; c.lineWidth = 5; c.beginPath(); for (let a = 0; a < TAU * 5; a += 0.1) c.lineTo(64 + Math.cos(a) * a * 1.95, 64 + Math.sin(a) * a * 1.95); c.stroke(); });
      const rg = new T.CylinderGeometry(1, 1, STRIP - 0.05, 22); rg.rotateX(Math.PI / 2);
      const rolls = SPANS.map((_, i) => { const m = add(mesh(rg, [std(0xffffff, { map: turfTex }), std(0xffffff, { map: end }), std(0xffffff, { map: end })])); m.position.z = Z_LAWN + (i + 0.5) * STRIP; return m; });
      setters.push(s => rolls.forEach((m, i) => { const t = (s.lawn - i * 0.05) / 0.5; m.visible = t > 0.005 && t < 0.985; if (!m.visible) return; const r = lerp(0.3, 0.09, Math.sqrt(t)); m.scale.set(r, r, 1); m.position.x = lerp(SPANS[i][0], SPANS[i][1], t) + r * 0.6; m.position.y = 0.05 + r; m.rotation.z = -t * 24; }));
      /* blades */
      const N = opt.blades || (small ? 9000 : 19000), r = rng(51), M = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), c = new T.Color(), A = new T.Color('#5c9a2a'), B = new T.Color('#a3d052');
      const pos = [], col = []; const rr = rng(6);
      for (let k = 0; k < 4; k++) { const a = rr() * TAU, x = (rr() - 0.5) * 0.09, z = (rr() - 0.5) * 0.09, w = 0.017, h = 0.1 + rr() * 0.06, l = 0.05; pos.push(x - Math.cos(a) * w, 0, z - Math.sin(a) * w, x + Math.cos(a) * w, 0, z + Math.sin(a) * w, x + Math.sin(a) * l, h, z - Math.cos(a) * l); col.push(0.5, 0.52, 0.45, 0.5, 0.52, 0.45, 1.12, 1.12, 1.0); }
      const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); bg.setAttribute('normal', new T.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); bg.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      const aT = new Float32Array(N), mat = std(0xffffff, { vertexColors: true, side: T.DoubleSide, roughness: 0.8 });
      mat.onBeforeCompile = s => {
        s.uniforms.uTime = U.time; s.uniforms.uLawn = U.lawn; s.uniforms.uAO = { value: aoTex }; s.uniforms.uAOk = U.ao;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aT; uniform float uTime, uLawn; varying vec2 vXZ;').replace('#include <begin_vertex>', `#include <begin_vertex>
          { vec3 ip = instanceMatrix[3].xyz; vXZ = ip.xz; float g = smoothstep( aT + .02, aT + .09, uLawn ); transformed *= g;
            float b = position.y * position.y * 9.; transformed.x += b * .22 * ( sin( uTime * 1.5 + ip.x * .8 + ip.z * .5 ) + .6 * sin( uTime * 2.7 + ip.z * 1.9 ) ); }`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vXZ; uniform sampler2D uAO; uniform vec3 uAOk;').replace('#include <color_fragment>', `#include <color_fragment>
          { vec3 ao = texture2D( uAO, vec2( ( vXZ.x + 8. ) / 16., ( vXZ.y + 6. ) / 12. ) ).rgb; diffuseColor.rgb *= mix( 1., ao.r, uAOk.r ) * mix( 1., ao.g, uAOk.g ) * mix( 1., ao.b, uAOk.b ); }`).replace('#include <normal_fragment_begin>', SOFT_FRAG);
      };
      const grass = new T.InstancedMesh(bg, mat, N); let n = 0;
      while (n < N) {
        const x = -7 + r() * 15, z = Z_LAWN + r() * 7.42; if (!inside(LAWN, x, z)) continue;
        const s = 0.8 + 0.5 * r(); grass.setMatrixAt(n, M.compose(new T.Vector3(x, 0.045, z), q.setFromEuler(e.set(0, r() * TAU, 0)), new T.Vector3(s, s * (0.85 + 0.4 * r()), s)));
        c.copy(A).lerp(B, clamp(0.15 + 0.5 * r() + 0.7 * (fbm(x * 0.9, z * 0.9 + 20) - 0.45))).multiplyScalar(Math.floor((z - Z_LAWN) / STRIP) % 2 ? 1.1 : 0.78); grass.setColorAt(n, c); aT[n] = turfAt(x, z); n++;
      }
      bg.setAttribute('aT', new T.InstancedBufferAttribute(aT, 1)); grass.receiveShadow = true; grass.frustumCulled = false; add(grass);
      setters.push(s => { grass.visible = s.lawn > 0; }); scene.userData.grass = grass;
    }

    /* ---------- planting ---------- */
    const grown = s => s.plants * (0.52 + 0.48 * s.bloom);
    {
      const r = rng(71), mat = bladeMaterial(U, 0.07), firm = std(0xffffff, { vertexColors: true, side: T.DoubleSide, roughness: 0.6 });
      firm.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', SOFT_FRAG); }; firm.customProgramCacheKey = () => 'firm';
      const y = (x, z) => (upper(x, z) > 0.1 ? TOP - 0.03 : 0.012);
      const set = (g, m, list) => parts(g, m, list.map(([x, z, s = 1], i) => ({ x, z, y: y(x, z), t: 0.1 + ((i * 0.37) % 1) * 0.3, d: 0.6, ry: r() * TAU, s: [s, s, s] })), 'plants', { how: 'grow', of: grown });
      /* scatter small things through a bed, keeping clear of bigger plants */
      const big = BALLS.concat(SPOTS);
      const scatter = (poly, n, gap, ok = () => true) => { const out = []; let tries = 0; const xs = poly.map(p => p[0]), zs = poly.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs); while (out.length < n && tries++ < 6000) { const x = lerp(x0, x1, r()), z = lerp(z0, z1, r()); if (!inside(poly, x, z) || !ok(x, z)) continue; if (Math.min(x + 7.85, 7.85 - x, 5.85 - z) < 0) continue; if (big.some(b => Math.hypot(b[0] - x, b[1] - z) < b[2] + gap * 0.55) || out.some(b => Math.hypot(b[0] - x, b[1] - z) < gap)) continue; out.push([x, z, 0.75 + 0.5 * r()]); } return out; };
      const basinClear = (x, z) => !(x > 4.75 && x < 7.25 && z > 1.6), free = (x, z) => !inside(GRAVEL, x, z) && Math.hypot(x - 6.4, z + 3.3) > 0.45;
      const tufts = [...scatter(BEDS[0], 26, 0.62), ...scatter(BEDS[1], 11, 0.5, basinClear), ...scatter(BEDS[2], 4, 0.5), ...scatter(UPPER, 20, 0.62, free)];
      set(plant.tuft(2, '#40602a', '#b3cc68'), mat, tufts.filter((_, i) => i % 3)); set(plant.tuft(5, '#5d6b3a', '#dccf8e'), mat, tufts.filter((_, i) => i % 3 === 0));
      set(plant.paw(3, '#d8331f', '#8fae3c'), mat, [[-7.25, 2.35, 1.05], [-6.75, 4.95, 1.1], [-4.75, 5.35, 0.95], [-7.4, 5.35, 1], [2.95, 0.95, 0.85], [-3.0, 5.72, 0.8]]);
      set(plant.paw(8, '#f2b81c', '#b9c648'), mat, [[-7.45, 3.35, 0.95], [-5.7, 5.55, 1], [2.9, -0.55, 0.85], [7.55, 2.45, 0.9], [4.25, 2.35, 0.8], [7.55, -1.95, 0.9]]);
      set(plant.agave(4), firm, [[-6.75, 3.0, 1.15], [-5.15, 4.7, 0.9], [6.75, 5.55, 1], [7.5, 5.1, 0.8], [4.35, 1.25, 0.9]]);
      set(plant.daisy(6), firm, [...scatter(BEDS[0], 17, 0.42), ...scatter(BEDS[1], 7, 0.4, basinClear), ...scatter(UPPER, 8, 0.4, free)]);
      set(plant.daisy(9, '#ffd84a', '#c97a12'), firm, [...scatter(BEDS[0], 9, 0.42), ...scatter(BEDS[2], 5, 0.36), ...scatter(UPPER, 6, 0.4, free)]);
      set(plant.grassTree(12, 0.95), mat, [[4.25, -4.35, 1.15]]); set(plant.grassTree(15, 0.55), mat, [[7.25, 0.65, 0.95]]); set(plant.grassTree(19, 0.4), mat, [[-7.3, 1.05, 0.8]]);
      /* clipped shrubs */
      const live = (g, x, z, t0, s0 = 1) => { g.position.set(x, y(x, z), z); add(g); setters.push(s => { const k = easeBack(clamp((grown(s) - t0) / 0.62)); g.visible = k > 0.01; g.scale.setScalar(Math.max(1e-3, k * s0)); }); return g; };
      BALLS.forEach(([x, z, R], i) => live(foliage(U, { blobs: [[0, R * 0.86, 0, R, R * 0.92, R]], n: Math.round(620 * R / 0.42), size: 0.085, wide: 0.42, colors: i % 3 === 1 ? ['#9fb39a', '#87a084', '#b8c9b0'] : ['#5f9440', '#7bb050', '#4c7f35'], seed: 90 + i, sway: 0.03 }), x, z, 0.1 + (i % 5) * 0.05));
      live(foliage(U, { blobs: [[0, 0.56, 0, 1.9, 0.56, 0.3]], box: true, n: small ? 1200 : 1900, size: 0.1, wide: 0.55, colors: ['#3f7a34', '#5a9a44', '#2f6429'], seed: 120, sway: 0.02 }), 5.85, -5.35, 0.1);
      const rocks = [[-6.05, 3.75, 0.34], [-5.6, 3.95, 0.2], [7.2, 4.75, 0.28], [4.05, -0.05 - 3.4, 0.3], [7.6, -0.35, 0.3], [3.3, 1.75, 0.22]];
      const rk = add(mesh(merge(rocks.map(([x, z, R], i) => place(boulder(R, i * 3 + 2, 0.75), x, y(x, z) + R * 0.3, z, 0, i, 0))), std(0xd9b98c, { map: stoneTex, roughness: 0.95 }))); setters.push(s => { const k = ss(0.05, 0.3, s.plants); rk.visible = k > 0; rk.position.y = -0.5 * (1 - k); });

      /* jacaranda: green canopy first, then the whole tree turns violet */
      const jac = new T.Group(), bark = std(0x8a6f58, { roughness: 1, map: timberTex('#8f7259', '#5b4433', '#b5987a', 33) });
      const tips = [[-1.25, 3.05, 0.5], [0.35, 3.2, 1.15], [1.4, 3.1, 0.1], [0.05, 3.2, -1.2], [-0.35, 3.75, 0.05], [0.85, 3.7, -0.6]];
      jac.add(mesh(merge([limb([[0, -0.1, 0], [0.06, 0.7, 0.02], [-0.04, 1.45, 0]], 0.2, 0.15, 8, 10), ...tips.map(([x, h, z]) => limb([[-0.03, 1.35, 0], [x * 0.35, 1.95, z * 0.35], [x * 0.75, h - 0.45, z * 0.75], [x, h, z]], 0.12, 0.035, 8, 7))]), bark));
      const canopy = foliage(U, { blobs: [[-1.3, 3.2, 0.5, 1.15, 0.62, 1.05], [0.35, 3.3, 1.2, 1.2, 0.6, 1.0], [1.45, 3.2, 0.1, 1.05, 0.6, 1.05], [0.05, 3.3, -1.25, 1.2, 0.6, 0.95], [-0.95, 3.75, -0.55, 0.95, 0.55, 0.95], [0.95, 3.8, -0.5, 0.95, 0.55, 0.9], [0.05, 4.1, 0.15, 1.35, 0.68, 1.25]], n: opt.leaves || (small ? 3200 : 6200), size: 0.155, wide: 0.62, colors: ['#8a6be0', '#a288ee', '#7a58d6', '#b9a4f7', '#6f4fc8'], core: '#7d5fd2', seed: 7, blossom: true, sway: 0.09 });
      jac.add(canopy);
      jac.position.set(6.4, TOP - 0.06, -3.3); add(jac);
      const leaf = new T.Color(0.05, 0.11, 0.03), core = canopy.userData.core;
      setters.push(s => { const k = easeBack(clamp((s.plants - 0.15) / 0.6)) * (0.6 + 0.42 * s.bloom); jac.visible = k > 0.01; jac.scale.setScalar(Math.max(1e-3, k)); U.bloom.value = s.bloom; core.material.color.copy(leaf).lerp(core.userData.blossom, ss(0.2, 0.9, s.bloom)); });
      /* a young gum in the front corner */
      const gum = new T.Group();
      gum.add(mesh(merge([limb([[0, -0.1, 0], [0.08, 0.8, 0.04], [-0.05, 1.7, 0.02], [0.05, 2.5, -0.03]], 0.085, 0.03, 10, 8), limb([[0.05, 0.75, 0.03], [0.4, 1.4, 0.15], [0.55, 2.0, 0.2]], 0.05, 0.02, 6, 6), limb([[-0.02, 1.2, 0.02], [-0.4, 1.75, -0.12], [-0.55, 2.2, -0.15]], 0.045, 0.018, 6, 6)]), std(0xefe4d3, { roughness: 0.75 })));
      gum.add(foliage(U, { blobs: [[0.05, 2.75, 0, 0.62, 0.52, 0.6], [0.6, 2.15, 0.2, 0.5, 0.4, 0.46], [-0.58, 2.3, -0.15, 0.5, 0.42, 0.46]], n: small ? 520 : 900, size: 0.17, wide: 0.3, colors: ['#8fae86', '#a9c39a', '#739a72', '#c0d2a8'], seed: 44, sway: 0.16 }));
      live(gum, 7.35, 5.45, 0.12, 0.92);

      /* fallen and falling blossom */
      const petal = new T.CircleGeometry(0.045, 5); petal.rotateX(-Math.PI / 2); const pm = std(0x9a7cf0, { side: T.DoubleSide, roughness: 0.8 }), spots = [];
      while (spots.length < 340) { const a = r() * TAU, d = 3.3 * Math.pow(r(), 0.6), x = 6.2 + Math.cos(a) * d, z = -2.9 + Math.sin(a) * d * 1.2; if (x > 7.85 || z < -5) continue; const u = upper(x, z); if (Math.abs(u) < 0.25 && u < 0) continue; spots.push({ x, z, y: u > 0 ? (u < 0.24 ? 0.995 : 0.9) : (x > 2.2 && z < -1.6 ? 0.92 : 0.12), t: 0.45 + 0.4 * r(), d: 0.12, ry: r() * 6, rx: r() * 0.4, s: [0.7 + r() * 0.8, 1, 0.7 + r() * 0.8] }); }
      parts(petal, pm, spots, 'bloom', { how: 'grow', cast: false });
      const F = 26, fly = add(new T.InstancedMesh(petal, pm, F)), seeds = Array.from({ length: F }, () => [r() * TAU, 0.4 + 1.9 * Math.sqrt(r()), r(), 0.05 + 0.05 * r(), r() * 6]); fly.frustumCulled = false; fly.castShadow = false;
      const M = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
      scene.userData.fly = t => { if (!fly.visible) return; seeds.forEach(([a, d, p, v, w], i) => { const u = (p + t * v) % 1; M.compose(new T.Vector3(6.3 + Math.cos(a) * d + 0.5 * Math.sin(t * 0.8 + w) - u * 0.9, 4.3 - 3.4 * u, -3.1 + Math.sin(a) * d + 0.4 * Math.cos(t * 0.7 + w) + u * 0.7), q.setFromEuler(e.set(t * 1.7 + w, w, t * 1.3)), new T.Vector3(1.15, 1.15, 1.15)); fly.setMatrixAt(i, M); }); fly.instanceMatrix.needsUpdate = true; };
      setters.push(s => { fly.visible = s.bloom > 0.85 && s.plants > 0.9; });
    }

    /* ---------- company: parrots that live in the jacaranda, butterflies over the beds ---------- */
    {
      /* wings are hinged in the vertex shader, so a whole flock is one draw call */
      const flapping = (speed, amp) => {
        const m = std(0xffffff, { vertexColors: true, side: T.DoubleSide, roughness: 0.6 });
        m.onBeforeCompile = s => {
          s.uniforms.uTime = U.time;
          s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aW; attribute vec2 aF; uniform float uTime;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
              if( aW > .5 ) { float an = aF.y * ${amp.toFixed(2)} * sin( uTime * ${speed.toFixed(1)} + aF.x ); transformed.x *= cos( an ) * mix( .3, 1., aF.y ); transformed.y += abs( position.x ) * sin( an ); }`);
        };
        m.customProgramCacheKey = () => 'flap' + speed;
        return m;
      };
      /* one wing as a strip of [x out, z front, z back, colour] */
      const wing = (side, ribs) => {
        const pos = [], col = [], c = new T.Color();
        for (let i = 1; i < ribs.length; i++) {
          const [x0, f0, b0, c0] = ribs[i - 1], [x1, f1, b1, c1] = ribs[i];
          for (const [x, z, h] of [[x0, f0, c0], [x0, b0, c0], [x1, f1, c1], [x1, f1, c1], [x0, b0, c0], [x1, b1, c1]]) { pos.push(side * x, 0, z); c.set(h); col.push(c.r, c.g, c.b); }
        }
        const g = new T.BufferGeometry(), n = pos.length;
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
        g.setAttribute('normal', new T.Float32BufferAttribute(pos.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Array(n / 3 * 2).fill(0), 2));
        return g;
      };
      const flock = (still, wings, mat, list) => {
        const a = merge(still), b = merge(wings), g = merge([a, b]), na = a.attributes.position.count, n = g.attributes.position.count;
        g.setAttribute('aW', new T.BufferAttribute(Float32Array.from({ length: n }, (_, k) => (k < na ? 0 : 1)), 1));
        g.setAttribute('aF', new T.InstancedBufferAttribute(Float32Array.from(list.flat()), 2));
        const m = add(new T.InstancedMesh(g, mat, list.length)); m.frustumCulled = false;
        return m;
      };
      const blob = (r, x, y, z, s, c) => tint(place(new T.SphereGeometry(r, 9, 7), x, y, z, 0, 0, 0, s).toNonIndexed(), c);
      const parrots = flock(
        [blob(1, 0, 0, 0, [0.075, 0.07, 0.17], '#2f9e3c'), blob(1, 0, -0.018, 0.06, [0.066, 0.06, 0.1], '#f26a2c'), blob(1, 0, 0.018, 0.125, [0.062, 0.058, 0.035], '#c9e04c'), blob(0.062, 0, 0.03, 0.175, 1, '#3a49c4'),
          tint(place(new T.ConeGeometry(0.02, 0.06, 6), 0, 0.018, 0.245, Math.PI / 2).toNonIndexed(), '#ea4326'), tint(place(new T.ConeGeometry(0.045, 0.26, 5), 0, 0, -0.25, -Math.PI / 2, 0, 0, [1, 1, 0.4]).toNonIndexed(), '#5fae35')],
        [-1, 1].map(d => wing(d, [[0.03, 0.09, -0.1, '#2f9e3c'], [0.2, 0.11, -0.09, '#59b83c'], [0.33, 0.06, -0.07, '#e8d13a'], [0.45, -0.02, -0.06, '#23324a']])),
        flapping(17, 0.95), [[0, 1], [1.9, 1], [4.1, 1], [0, 0]]);
      const flutter = flock([tint(new T.BoxGeometry(0.014, 0.014, 0.1).toNonIndexed(), '#3a2a20')], [-1, 1].map(d => wing(d, [[0.004, 0.06, -0.05, '#ffffff'], [0.07, 0.085, -0.075, '#ffffff'], [0.115, 0.04, -0.03, '#d9d2c4']])),
        flapping(15, 1.15), Array.from({ length: 7 }, (_, k) => [k * 2.3, 1]));
      ['#ffffff', '#ffd23f', '#ff9a3c', '#ffffff', '#ffe27a', '#ffb25e', '#ffffff'].forEach((c, k) => flutter.setColorAt(k, new T.Color(c)));
      /* out of the tree, once around the yard, and back into the tree */
      const loop = new T.CatmullRomCurve3([[6.4, 4.7, -3.2], [4.2, 5.9, 0.2], [-0.6, 4.9, 4.4], [-6.2, 4.3, 3.6], [-8.4, 5.0, -1.6], [-4.0, 5.7, -6.0], [2.2, 6.1, -5.4], [6.2, 5.0, -3.4]].map(p => new T.Vector3(...p)), false, 'centripetal');
      const HOMES = [[-6.9, 0.85, 2.6], [-6.1, 0.95, 4.6], [-4.3, 0.8, 5.2], [-7.1, 1.05, 4.9], [4.6, 1.75, -3.6], [6.9, 1.6, -0.9], [3.3, 0.95, 0.9]];
      const M = new T.Matrix4(), L = new T.Matrix4(), q = new T.Quaternion(), r = new T.Quaternion(), e = new T.Euler(), p = new T.Vector3(), d = new T.Vector3(), up = new T.Vector3(0, 1, 0), v = new T.Vector3(), o = new T.Vector3();
      scene.userData.life = t => {
        if (!parrots.visible) return;
        for (let i = 0; i < 3; i++) {
          const u = ((t + 21 - i * 0.4) % 24) / 11, k = u > 0 && u < 1 ? ss(0, 0.06, u) * (1 - ss(0.95, 1, u)) : 0;
          if (k) {
            loop.getPointAt(u, p); loop.getTangentAt(u, d); loop.getTangentAt(Math.min(1, u + 0.03), v);
            const bank = clamp((d.x * v.z - d.z * v.x) * 5, -0.7, 0.7);
            q.setFromRotationMatrix(L.lookAt(o.copy(p).add(d), p, up)).multiply(r.setFromEuler(e.set(0, 0, bank)));
            p.x += (i - 1) * 0.55 * -d.z; p.z += (i - 1) * 0.55 * d.x; p.y += 0.12 * Math.sin(t * 3 + i * 2);
          }
          parrots.setMatrixAt(i, M.compose(p, q, v.setScalar(k * 1.5 || 1e-4)));
        }
        /* one stays on the pergola, looking about */
        const c = t % 7, hop = c > 5 && c < 5.5 ? 0.13 * Math.sin((c - 5) * TAU) : 0, turn = 0.5 * Math.sin(Math.floor(t / 3.5) * 2.1);
        parrots.setMatrixAt(3, M.compose(p.set(-2.15 + 0.12 * Math.sin(Math.floor(t / 7) * 1.7), 3.05 + Math.max(0, hop), 0.18), q.setFromEuler(e.set(-0.35, -0.5 + turn, 0)), v.setScalar(1.4)));
        parrots.instanceMatrix.needsUpdate = true;
        if (!flutter.visible) return;
        HOMES.forEach(([x, y, z], i) => {
          const w = i * 1.7; p.set(x + 0.55 * Math.sin(t * 0.7 + w) + 0.15 * Math.sin(t * 2.3 + w), y + 0.16 * Math.sin(t * 1.9 + w) + 0.06 * Math.sin(t * 6 + w), z + 0.45 * Math.cos(t * 0.55 + w * 1.3));
          flutter.setMatrixAt(i, M.compose(p, q.setFromEuler(e.set(-0.25, Math.atan2(0.38 * Math.cos(t * 0.7 + w), -0.25 * Math.sin(t * 0.55 + w * 1.3)), 0)), v.setScalar(1.5)));
        });
        flutter.instanceMatrix.needsUpdate = true;
      };
      setters.push(s => { const out = s.bloom > 0.85 && s.plants > 0.9; parrots.visible = out && s.dusk < 0.75; flutter.visible = out && s.dusk < 0.7; });
    }

    /* ---------- evening: festoon, path lights, glow ---------- */
    {
      const dot = tex(64, 64, g => { const a = g.createRadialGradient(32, 32, 0, 32, 32, 32); a.addColorStop(0, 'rgba(255,255,255,1)'); a.addColorStop(0.25, 'rgba(255,255,255,.55)'); a.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = a; g.fillRect(0, 0, 64, 64); });
      const bulbs = [], cords = [];
      for (const [a, b] of [[[-7.3, 2.55, -0.05], [-1.3, 2.55, -0.05]], [[-7.3, 2.5, -3.1], [-1.3, 2.55, -0.05]]]) {
        const P = []; for (let i = 0; i <= 18; i++) { const t = i / 18; P.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - 1.5 * t * (1 - t) * (0.55 + 0.45 * Math.abs(Math.cos(t * TAU))), lerp(a[2], b[2], t)]); }
        cords.push(limb(P, 0.012, 0.012, 36, 4)); for (let i = 1; i < 18; i += 2) bulbs.push([P[i][0], P[i][1] - 0.09, P[i][2]]);
      }
      const string = new T.Group(); string.add(mesh(merge(cords), dark, false));
      const bulbMat = new T.MeshStandardMaterial({ color: 0xfff3d8, emissive: 0xffc46b, emissiveIntensity: 0.15, roughness: 0.3 });
      string.add(mesh(merge(bulbs.map(b => place(new T.SphereGeometry(0.052, 10, 8), ...b))), bulbMat, false)); pop(string, 'build', 0.92, 0.08);
      const PATH = [[-6.45, 0.55], [-6.25, 2.6], [-4.6, 4.15], [-2.2, 5.1], [2.7, 1.1], [3.7, 2.4], [7.0, 4.65]];
      parts(merge([place(new T.CylinderGeometry(0.03, 0.03, 0.42, 8), 0, 0.21, 0), place(new T.CylinderGeometry(0.1, 0.12, 0.05, 14), 0, 0.44, 0)]), dark, PATH.map(([x, z], i) => ({ x, z, y: 0.02, t: 0.86 + i * 0.012, d: 0.06 })), 'build', { how: 'rise' });
      /* lights come on one after another as the evening arrives, each with a small flare */
      const glow = (pts, size, color, y, from) => {
        const g = new T.BufferGeometry(), tone = new Float32Array(pts.length * 3);
        g.setAttribute('position', new T.Float32BufferAttribute(pts.flatMap(p => [p[0], y ?? p[1], p[p.length - 1]]), 3)); g.setAttribute('color', new T.BufferAttribute(tone, 3));
        /* point sizes ignore the lens, so allow for it: size is then the width in metres */
        const m = new T.PointsMaterial({ map: dot, color, size: size / Math.tan(cam.fov * Math.PI / 360), transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexColors: true }), o = add(new T.Points(g, m)); o.frustumCulled = false;
        setters.push(s => {
          const lit = ss(0.9, 1, s.build) * (0.35 + 0.65 * s.dusk); let any = false;
          pts.forEach((_, i) => { const k = ss(0, 0.07, s.dusk - from - 0.38 * i / pts.length), w = lit * (k + 1.6 * k * (1 - k)); tone[i * 3] = tone[i * 3 + 1] = tone[i * 3 + 2] = w; any ||= w > 0.01; });
          o.visible = any; g.attributes.color.needsUpdate = true;
        });
      };
      glow(bulbs, 0.5, 0xffab45, undefined, 0.1); glow(PATH, 0.62, 0xffb050, 0.44, 0.16);
      const pool = new T.PlaneGeometry(1, 1); pool.rotateX(-Math.PI / 2);
      const pm = new T.MeshBasicMaterial({ map: dot, color: 0xffa640, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0 });
      const pools = [...PATH.map(p => [p[0], 0.15, p[1], 2.1]), [-4.4, 0.07, -1.2, 5.6], [4.95, TOP + 0.02, -0.2, 3.2], [6, 0.32, 2.3, 1.5]].map(([x, y, z, s]) => { const m = mesh(pool, pm, false, false); m.position.set(x, y, z); m.scale.set(s, 1, s); return add(m); });
      setters.push(s => { pm.opacity = 0.5 * s.dusk * ss(0.9, 1, s.build); pools.forEach(o => { o.visible = pm.opacity > 0.01; }); bulbMat.emissiveIntensity = lerp(0.15, 5, s.dusk); });
    }

    /* ---------- the worker (crew.js); the garden is complete without him ---------- */
    const groundY = (x, z, s) => lerp(rawH(x, z), doneH(x, z), ss(0.05, 0.9, s.dig)) + (groundY.onLawn(x, z) ? 0.07 * ss(0, 0.3, s.lawn) : 0); groundY.onLawn = (x, z) => inside(LAWN, x, z);
    const crew = window.makeCrew && opt.crew !== false ? window.makeCrew({ scene, U, groundY, span: SPANS[6], rollAt: Z_LAWN + 6.5 * STRIP }) : null;

    /* ---------- state ---------- */
    const materials = new Set(); scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => m.isMeshStandardMaterial && materials.add(m)); });
    materials.forEach(m => { m.userData.env = m.envMapIntensity; });
    const DAY = new T.Color(0xffeed2), EVE = new T.Color(0xc0a4ff), state = { setout: 0, keep: 0, dig: 1, digger: 0, pipes: 1, spray: 0, build: 1, lawn: 1, plants: 1, bloom: 1, dusk: 0 };
    let dirty = true;
    function set(next) {
      let changed = false;
      for (const k in next) if (Math.abs(state[k] - next[k]) > 1e-4) { state[k] = next[k]; changed = true; }
      if (!changed && !dirty) return;
      setters.forEach(f => f(state));
      const d = state.dusk; U.dusk.value = d; U.ao.value.set(1, ss(0.1, 0.8, state.build), ss(0.2, 0.9, state.plants) * (0.4 + 0.6 * state.bloom));
      sun.intensity = lerp(3, 0.55, d); sun.color.copy(DAY).lerp(EVE, d); hemi.intensity = lerp(0, 0.75, d);
      materials.forEach(m => { m.envMapIntensity = m.userData.env * lerp(0.62, 0.2, d); });
      glassMat.emissiveIntensity = 1.5 * d; lamps.forEach(([l, i], n) => { l.intensity = i * d * (n ? ss(0.85, 1, state.build) : 1); });
      renderer.toneMappingExposure = lerp(1.0, 1.18, d);
      dirty = true;
    }

    /* ---------- camera: fits the yard inside a rectangle of the page ---------- */
    const eye = { x: 0, y: 0, w: 600, h: 500, az: -0.5, el: 0.56, zoom: 1, tx: 0, ty: 0.35, tz: 0 };
    let cw = 1, ch = 1;
    function resize(w, h, ratio) { if (w !== cw || h !== ch) dirty = true; cw = w; ch = h; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); U.px.value = ratio * h * 0.09; }
    function view(v) {
      Object.assign(eye, v);
      const half = Math.tan(cam.fov * Math.PI / 360), mpp = Math.max(21.4 / eye.w, 17.2 / eye.h) / eye.zoom, d = mpp * ch / (2 * half);
      cam.aspect = cw / ch; cam.near = Math.max(0.5, d * 0.3); cam.far = d + 70;
      cam.position.set(eye.tx + d * Math.cos(eye.el) * Math.sin(eye.az), eye.ty + d * Math.sin(eye.el), eye.tz + d * Math.cos(eye.el) * Math.cos(eye.az));
      cam.lookAt(eye.tx, eye.ty, eye.tz);
      cam.setViewOffset(cw, ch, -(eye.x + eye.w / 2 - cw / 2), -(eye.y + eye.h / 2 - ch / 2), cw, ch);
      cam.updateMatrixWorld();
    }
    const v3 = new T.Vector3();
    function project(x, y, z) { v3.set(x, y, z).project(cam); return [(v3.x + 1) / 2 * cw, (1 - v3.y) / 2 * ch]; }
    function render(t) {
      U.time.value = t;
      if (state.digger > 0.01) { digPose(t); dirty = true; }
      scene.userData.fly(t); scene.userData.life(t); crew?.update(t, state);
      if (dirty) { renderer.shadowMap.needsUpdate = true; dirty = false; }
      renderer.render(scene, cam);
    }
    set({});
    /* after the browser drops and returns the graphics context */
    function restore() { scene.environment = sky(); dirty = true; }
    return { set, view, render, project, resize, restore, crew, state, eye, renderer, scene, camera: cam };
  };

  /* clipped shrubs [x, z, radius] and spots reserved for feature plants */
  const BALLS = [[-6.95, 0.55, 0.36], [-7.3, 4.3, 0.46], [-6.55, 4.05, 0.34], [-5.9, 4.85, 0.42], [-4.0, 5.1, 0.3], [2.95, 0.2, 0.3], [3.55, 1.95, 0.36], [7.35, -1.35, 0.42], [7.5, -0.75 - 1.9, 0.36], [4.55, -3.7, 0.38], [5.35, -4.35, 0.42], [6.95, -4.4, 0.4], [6.9, 1.0, 0.3], [6.25, 5.65, 0.32]];
  const SPOTS = [[-7.25, 2.35, 0.3], [-6.75, 4.95, 0.3], [-4.75, 5.35, 0.3], [-7.4, 5.35, 0.3], [2.95, 0.95, 0.25], [-3, 5.72, 0.25], [-7.45, 3.35, 0.3], [-5.7, 5.55, 0.3], [2.9, -0.55, 0.25], [7.55, 2.45, 0.3], [4.25, 2.35, 0.25], [7.55, -1.95, 0.3], [-6.75, 3, 0.5], [-5.15, 4.7, 0.4], [6.75, 5.55, 0.4], [7.5, 5.1, 0.3], [4.35, 1.25, 0.4], [4.25, -4.35, 0.5], [7.25, 0.65, 0.4], [-7.3, 1.05, 0.4], [7.35, 5.45, 0.2], [-6.05, 3.75, 0.3], [7.2, 4.75, 0.25], [4.05, -3.45, 0.25], [7.6, -0.35, 0.25], [3.3, 1.75, 0.2]];
})();
