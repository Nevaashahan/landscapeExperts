/* page.js
   Ties the page to the 3D garden: scrolling builds it, the quote form rebuilds it. The page reads fine without any of this. */
{
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
  const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const root = document.documentElement, calm = matchMedia('(prefers-reduced-motion: reduce)'), night = matchMedia('(prefers-color-scheme: dark)');
  const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : night.matches);

  /* ---------- menu ---------- */
  const menu = $('#menu'), links = $('#links');
  const showMenu = on => { links.classList.toggle('open', on); menu.setAttribute('aria-expanded', on); };
  menu.addEventListener('click', () => showMenu(!links.classList.contains('open')));
  links.addEventListener('click', () => showMenu(false));
  addEventListener('keydown', e => { if (e.key === 'Escape') showMenu(false); });

  /* ---------- calendar: mark this month and say what it is good for ---------- */
  {
    const m = new Date().getMonth(), name = new Date().toLocaleDateString('en-AU', { month: 'long' });
    const say = [
      'Get the design done and the digging started while the ground is dry, and your beds will be ready when the autumn rain arrives.',
      'This is planting time. The soil is still warm, the rain is on its way, and whatever goes in now gets months to put roots down before summer.',
      'Still a good time for natives, trees and shrubs. Sort out a new lawn now and it can go down in spring.',
      'This is lawn season. Test the irrigation too, before the first hot week finds the broken bits for you.'
    ][m < 2 || m === 11 ? 0 : m < 5 ? 1 : m < 8 ? 2 : 3];
    const p = $('#now'), b = document.createElement('b'); b.textContent = `It's ${name}.`; p.replaceChildren(b, ` ${say}`);
    const cal = $('#cal'), mark = document.createElement('div'); mark.className = 'mark-now';
    const put = () => { mark.style.gridColumn = innerWidth > 760 ? `${m + 2}` : `${m + 1}`; }; put(); addEventListener('resize', put);
    cal.prepend(mark); $$('.m', cal)[m].classList.add('is');
    $$('.m', cal).forEach((el, i) => { const col = () => { el.style.gridColumn = innerWidth > 760 ? i + 2 : i + 1; }; col(); addEventListener('resize', col); });
  }

  /* ---------- quote form ---------- */
  const needs = ['design', 'dig', 'water', 'build', 'lawn', 'care'], on = k => $(`#n-${k}`).checked;
  const LIKE = [[25, 'a balcony or a small courtyard'], [45, 'about a double garage'], [90, 'a unit or townhouse yard'], [170, 'a small backyard'], [300, 'about a tennis court'], [480, 'a big family backyard'], [650, 'most of a suburban block'], [1e4, 'a whole suburban block']];
  function brief() {
    const m = +$('#area').value, list = needs.filter(on).map(k => $(`#n-${k}`).value), now = $('[name=now]:checked')?.value, v = id => $(id).value.trim();
    $('#m2').textContent = m >= 800 ? '800 m² or more' : `${m} m²`; $('#like').textContent = LIKE.find(l => m <= l[0])[1];
    const lines = ['Hi Landscape Experts,', '', list.length ? 'I\'d like a quote for:' : 'I\'d like to talk about my garden. I\'m not sure yet what it needs.', ...list.map(l => `- ${l}`), ''];
    if (now) lines.push(`There now: ${now.toLowerCase()}`);
    lines.push(`Rough size: ${m >= 800 ? '800 m² or more' : `about ${m} m²`}`);
    if (v('#suburb')) lines.push(`Suburb: ${v('#suburb')}`);
    if (v('#more')) lines.push(`Also: ${v('#more')}`);
    if (v('#name')) lines.push('', 'Thanks,', v('#name'));
    const text = lines.join('\n'); $('#brief').textContent = text;
    $('#send').href = `mailto:info@landscapeexperts.au?subject=${encodeURIComponent(`Quote request${v('#suburb') ? `, ${v('#suburb')}` : ''}`)}&body=${encodeURIComponent(text.replace(/\n/g, '\r\n'))}`;
    return text;
  }
  $('#form').addEventListener('input', brief); $('#form').addEventListener('submit', e => e.preventDefault());
  $('#copy').addEventListener('click', async e => {
    const b = e.currentTarget, text = brief();
    try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; $('#told').textContent = 'Brief copied'; }
    catch { const r = document.createRange(); r.selectNodeContents($('#brief')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = 'Selected, now copy'; }
    setTimeout(() => { b.textContent = 'Copy it'; }, 2400);
  });
  const IDEAS = { dry: [['design', 'dig', 'care'], 'old', 90], family: [['design', 'water', 'build', 'lawn', 'care'], 'old', 240], court: [['design', 'build', 'care'], 'bare', 40], shop: [['design', 'water', 'build', 'care'], 'shop', 80] };
  $$('[data-idea]').forEach(b => b.addEventListener('click', () => {
    const [list, now, m] = IDEAS[b.dataset.idea]; needs.forEach(k => { $(`#n-${k}`).checked = list.includes(k); });
    $(`#w-${now}`).checked = true; $('#area').value = m;
    const more = $('#more'), line = `Something like the ${$('h3', b.parentNode).textContent.toLowerCase()} concept.`; if (!more.value || /^Something like the .+ concept\.$/.test(more.value)) more.value = line;
    $('#form').dispatchEvent(new Event('input', { bubbles: true })); $('#quote').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' });
  }));
  brief();

  /* ---------- small things that move once as they come on screen; without this they are simply there ---------- */
  if (!calm.matches) {
    const score = $('.score'), num = $('b', score), full = num.textContent, touch = !matchMedia('(hover: hover) and (pointer: fine)').matches, ideas = $$('.idea').map(card => [card, $('img', card)]);
    const count = ms0 => requestAnimationFrame(function step(ms) { const t = clamp((ms - (ms0 ??= ms)) / 1100); num.textContent = t < 1 ? (full * (1 - (1 - t) ** 3)).toFixed(1) : full; if (t < 1) requestAnimationFrame(step); });
    const shows = [{ el: $('#cal') }, { el: score, arm: () => { num.textContent = '0.0'; }, go: count }];
    let queued = false;
    const look = () => {
      queued = false; const vh = innerHeight;
      for (const s of shows) {
        if (s.done) continue; const top = s.el.getBoundingClientRect().top;
        if (!s.armed) { if (top > vh && top < vh * 1.9) { s.armed = true; s.el.classList.add('wait'); s.arm?.(); } }
        else if (top < vh * 0.82) { s.done = true; s.el.classList.replace('wait', 'play'); s.go?.(); }
      }
      if (touch) for (const [card, img] of ideas) { const r = card.getBoundingClientRect(); if (r.bottom > 0 && r.top < vh) img.style.transform = `perspective(1100px) rotateY(${(((r.top + r.height / 2) / vh - 0.5) * -18).toFixed(1)}deg)`; }
    };
    addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(look); } }, { passive: true });
    /* with a mouse, the concept gardens lean towards the pointer */
    if (!touch) for (const [card, img] of ideas) {
      card.addEventListener('pointermove', e => { const r = card.getBoundingClientRect(); img.style.transform = `perspective(1100px) rotateY(${(((e.clientX - r.left) / r.width - 0.5) * 18).toFixed(1)}deg) rotateX(${((0.5 - (e.clientY - r.top) / r.height) * 11).toFixed(1)}deg) scale(1.04)`; });
      card.addEventListener('pointerleave', () => { img.style.transform = ''; });
    }
  }

  /* ---------- the garden ---------- */
  const canvas = $('#garden'), hero = $('.hero'), steps = $$('.step'), quote = $('#quote'), slot = $('.slot'), rail = $$('.rail a');
  const FULL = { setout: 0, keep: 0, dig: 1, digger: 0, pipes: 1, spray: 0, build: 1, lawn: 1, plants: 1, bloom: 1, dusk: 0 };
  /* a[i] is how far step i has arrived: 0 off screen, 1 settled, a little more once you read on */
  function story(a, base) {
    const s = { ...FULL }, r = clamp(a[0] / 0.7), gone = (x, y) => 1 - ss(x, y, r);
    s.bloom = Math.max(gone(0, 0.25), ss(0, 0.55, a[5])); s.plants = Math.max(gone(0.08, 0.42), ss(0.55, 1.05, a[4])); s.lawn = Math.max(1 - clamp((r - 0.2) / 0.42), clamp((a[4] - 0.05) / 0.75));
    s.build = Math.max(gone(0.4, 0.88), clamp((a[3] - 0.05) / 0.95)); s.dig = Math.max(gone(0.72, 1), ss(0.12, 0.95, a[1])); s.pipes = r < 0.3 ? 1 : clamp((a[2] - 0.12) / 0.7);
    s.setout = clamp((a[0] - 0.62) / 0.36); s.digger = ss(0, 0.3, a[1]) * (1 - ss(0, 0.32, a[2])); s.spray = ss(0.68, 1, a[2]) * (1 - ss(0, 0.16, a[3]));
    s.dusk = mix(mix(base, base * 0.45, r), 1, ss(0.45, 1.1, a[5]));
    return s;
  }
  function wish(base) {
    const [design, dig, water, build, lawn, care] = needs.map(on).map(Number), any = dig || water || build || lawn || care;
    return { setout: design, keep: design, dig: any ? 1 : 0, digger: dig, pipes: water, spray: water, build, lawn, plants: care, bloom: care, dusk: base };
  }

  /* build it once the page has painted, so the first view never waits for 3D */
  function boot() {
    const small = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700;
    let G = null;
    try { if (window.createGarden) G = createGarden(canvas, { small, still: !!window.TEST }); }
    catch (e) { console.warn('3D is off:', e.message); }
    if (!G) { root.classList.add('flat'); return; }
    /* camera for the hero, each step, and the quote form */
    const EYE = [[-0.5, 0.47, 1], [-0.42, 0.66, 1], [-0.66, 0.46, 1], [-0.24, 0.52, 1.02], [-0.7, 0.42, 1], [-0.34, 0.64, 1], [-0.55, 0.36, 1.04]], ASK = [-0.46, 0.5, 1], HOME = [0, 0.35, 0];
    /* when a service is ticked, look at what it added for a moment: angle, height, zoom, then the point to look at */
    const LOOK = { design: [-0.42, 0.74, 1.04, 0, 0.3, 0.4], dig: [-0.72, 0.42, 1.32, 0.6, 0.3, 1.8], water: [-0.2, 0.5, 1.16, 0.2, 0.2, 2], build: [-0.78, 0.38, 1.24, 0.6, 1, -0.8], lawn: [-0.3, 0.7, 1.14, 1, 0, 2.2], care: [-0.5, 0.33, 1.18, 1.2, 1.4, 0] };
    let look = null, lookEnd = 0;
    needs.forEach(k => $(`#n-${k}`).addEventListener('change', e => { look = e.target.checked && !calm.matches ? LOOK[k] : null; lookEnd = clock + 3.4; }));
    /* the film: caption, seconds, page colour */
    const REEL = [['Back to bare dirt', 1.5, ''], ['Design it', 1.7, 'chalk'], ['Dig and level', 2.2, 'clay'], ['Water first', 2.1, 'water'], ['Build it', 2.5, 'stone'], ['Roll out the lawn', 2.3, 'turf'], ['Let it grow', 2.7, 'dusk'], ['Sit back', 1.7, 'dusk'], ['', 1.4, '']];
    const play = $('#play'), hint = $('#hint'), resting = hint.textContent; let film = -1, shot = -1;
    function roll(on) { film = on ? 0 : -1; shot = -1; hero.classList.toggle('playing', on); $('b', play).textContent = on ? 'Stop' : 'Watch it build'; if (!on) { hero.classList.remove('night'); hero.style.removeProperty('--field'); hint.textContent = resting; } }
    if (calm.matches) play.style.display = 'none'; play.addEventListener('click', () => roll(film < 0));
    /* film time to the same stage values that scrolling produces, plus how far the closing shot has run */
    function reel() {
      let n = 0, t = film; while (n < REEL.length && t >= REEL[n][1]) t -= REEL[n++][1];
      if (n >= REEL.length) { roll(false); return null; }
      const q = t / REEL[n][1];
      if (n !== shot) { shot = n; const [say, , c] = REEL[n]; hint.textContent = say || resting; hero.classList.toggle('night', c === 'dusk'); if (c) hero.style.setProperty('--field', `var(--f-${c})`); else hero.style.removeProperty('--field'); }
      return { a: [n ? (n > 1 ? 1.2 : 0.7 + 0.5 * q) : 0.7 * q, ...[2, 3, 4, 5, 6].map(i => (n > i ? 1.2 : n === i ? 1.2 * q : 0))], out: n === 8 ? ss(0, 1, q) : 0 };
    }
    const TAGS = { 2: [['Pop-up sprinkler', -1, 0.4, 5.6], ['Drip line for the beds', -7.05, 0.1, 2.6], ['Main line', 2.3, 0.1, -0.9]], 3: [['Water feature', 6.0, 0.85, 1.9], ['Pergola', -7.3, 2.95, -0.1], ['Sandstone steps', 2.45, 0.65, -2.4]], 5: [['Jacaranda', 6.4, 4.7, -3.0], ['Kangaroo paw', -4.75, 1.15, 5.35], ['Grass tree', -7.3, 1.35, 1.05]] };
    const tags = Object.entries(TAGS).flatMap(([i, list]) => list.map(([t, x, y, z], n) => { const el = document.createElement('span'); el.textContent = t; $('#tags').append(el); return { el, i: +i, n, p: [x, y, z] }; }));
    let W = 1, H = 1, VH = 1, narrow = false, tops = [], heroBox = {}, quoteTop = 0, quoteEnd = 0, stepsEnd = 0, ratio = 1;
    const cur = { ...FULL }, eye = { x: 0, y: 0, w: 1, h: 1, az: EYE[0][0], el: EYE[0][1], zoom: 1, tx: 0, ty: 0.35, tz: 0 };
    let spin = 0, tilt = 0, pull = 0, zone = '', first = true, last = 0, clock = 0, slow = 0, frames = 0, checked = 0;

    function measure() {
      W = canvas.clientWidth; H = canvas.clientHeight; VH = innerHeight; narrow = W <= 980;
      const y = scrollY, at = el => el.getBoundingClientRect().top + y; tops = steps.map(at); quoteTop = at(quote); quoteEnd = quoteTop + quote.offsetHeight; stepsEnd = tops[5] + steps[5].offsetHeight;
      if (narrow) { const t = at(slot); heroBox = { x: -W * 0.01, y: t - 6, w: W * 0.99, h: Math.max(270, Math.min(hero.offsetTop + hero.offsetHeight, VH) - t - 26) }; } else heroBox = { x: W * 0.36, y: 46, w: W * 0.63, h: VH - 60 };
      const want = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.4e6 / (W * H))) * (slow ? 0.7 ** slow : 1);
      if (canvas.width !== Math.floor(W * want) || canvas.height !== Math.floor(H * want)) { ratio = want; G.resize(W, H, ratio); }
    }
    const stepBox = () => (narrow ? { x: 0, y: 62, w: W, h: VH * 0.43 } : { x: W * 0.385, y: 54, w: W * 0.605, h: VH - 104 });
    const askBox = () => (narrow ? { x: 0, y: 60, w: W, h: VH * 0.37 } : { x: Math.max(W * 0.47, 540), y: 60, w: W - Math.max(W * 0.47, 540) - 24, h: VH - 60 });

    function update(dt, t) {
      const y = scrollY, a = tops.map(top => { const v = clamp((0.85 * VH - (top - y)) / (0.85 * VH), 0, 1.2); return calm.matches ? (v > 0.5 ? 1.2 : 0) : v; });
      const asking = quoteTop - y < VH && quoteEnd - y > 60, telling = stepsEnd - y > 56, now = telling ? 'story' : asking ? 'ask' : '';
      const base = isDark() ? 0.6 : 0;
      if (!now) { if (zone) { zone = ''; tags.forEach(o => o.el.classList.remove('on')); } canvas.style.visibility = 'hidden'; return false; }
      canvas.style.visibility = 'visible';
      const jump = now !== zone || first; zone = now; first = false;
      if (film >= 0) { film += dt; if (now !== 'story' || y > VH * 0.25) roll(false); }
      const cut = film >= 0 ? reel() : null, b = cut ? cut.a : a;
      const goal = now === 'story' ? story(b, base) : wish(base), k = jump || calm.matches ? 1 : 1 - Math.exp(-dt * (now === 'ask' ? 3.2 : 9));
      if (cut) goal.dusk = mix(goal.dusk, base, cut.out);
      for (const n in goal) cur[n] = Math.abs(goal[n] - cur[n]) < 0.002 ? goal[n] : mix(cur[n], goal[n], k);
      G.set(cur);
      /* where the garden sits on the page, and where we look from */
      let box, view;
      if (now === 'story') {
        const f = ss(0, 0.8, a[0]), s = stepBox(); box = {}; for (const n in s) box[n] = mix(heroBox[n], s[n], f);
        view = EYE[0].slice(); b.forEach((v, i) => { const q = ss(0.1, 0.95, v); view = view.map((c, j) => mix(c, EYE[i + 1][j], q)); }); if (cut) view = view.map((c, j) => mix(c, EYE[0][j], cut.out));
      } else { box = askBox(); view = look && t < lookEnd ? look : ASK; }
      const aim = view.length > 3 ? view.slice(3).map((c, j) => (narrow ? mix(HOME[j], c, 0.5) : c)) : HOME;
      if (narrow) view = [view[0], view[1] + 0.03, 1 + (view[2] - 1) * 0.4];
      if (!drag) { pull *= Math.exp(-dt * 3); spin += pull * dt; if (jump) spin = tilt = 0; }
      const e = jump || calm.matches ? 1 : 1 - Math.exp(-dt * 8), idle = calm.matches ? 0 : 0.09 * Math.sin(t * 0.22);
      for (const n of ['x', 'y', 'w', 'h']) eye[n] = mix(eye[n], box[n], e);
      spin = clamp(spin, -1.25 - view[0], 1.35 - view[0]);
      const g = now === 'ask' && !drag && !jump && !calm.matches ? 1 - Math.exp(-dt * 3) : e;
      eye.az = mix(eye.az, view[0] + spin + idle, g); eye.el = mix(eye.el, clamp(view[1] + tilt, 0.2, 1.1), g); eye.zoom = mix(eye.zoom, view[2], g);
      ['tx', 'ty', 'tz'].forEach((n, j) => { eye[n] = mix(eye[n], aim[j], g); });
      G.view(eye);
      /* name tags and step rail */
      const at = a.reduce((m, v, i) => (v > 0.55 ? i : m), -1);
      rail.forEach((r, i) => (i === at ? r.setAttribute('aria-current', 'step') : r.removeAttribute('aria-current')));
      tags.forEach(o => { const show = now === 'story' && !cut && a[o.i] > 0.97 && (a[o.i + 1] ?? 0) < 0.06 && !(narrow && o.n > 1) && (o.i < 5 || stepsEnd - y > VH * 0.8); o.el.classList.toggle('on', show); if (show || o.el.classList.contains('on')) { const [px, py] = G.project(...o.p); const over = Math.max(0, px - 13 + (o.w ||= o.el.offsetWidth) + 8 - W); o.el.style.setProperty('--stem', `${12 + over}px`); o.el.style.transform = `translate(${Math.round(px - 13 - over)}px,${Math.round(Math.max(66, py - 54))}px)`; } });
      return true;
    }

    /* drag, buttons and arrow keys turn the garden */
    let drag = null;
    addEventListener('pointerdown', e => { if (!zone || e.button || !e.target.closest('.live') || e.target.closest('.panel,.say,.rail,.turn,a,button')) return; if (e.pointerType === 'touch' && narrow && (e.clientY < eye.y || e.clientY > eye.y + eye.h)) return; drag = { x: e.clientX, y: e.clientY, id: e.pointerId, t: performance.now() }; pull = 0; root.style.cursor = 'grabbing'; });
    addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y, n = performance.now(); spin -= dx * 0.0052; if (e.pointerType === 'mouse') tilt = clamp(tilt + dy * 0.003, -0.3, 0.45); pull = clamp(-dx * 0.0052 / Math.max(0.008, (n - drag.t) / 1000), -3, 3); drag = { ...drag, x: e.clientX, y: e.clientY, t: n }; });
    const drop = () => { drag = null; root.style.cursor = ''; }; addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
    addEventListener('dragstart', e => { if (drag) e.preventDefault(); });
    $('#left').addEventListener('click', () => { pull = 1.7; }); $('#right').addEventListener('click', () => { pull = -1.7; });

    function frame(ms) {
      requestAnimationFrame(frame);
      const dt = Math.min(0.05, (ms - last) / 1000 || 0.016), real = ms - last; last = ms;
      if (document.hidden || lost) return; clock += calm.matches ? 0 : dt;
      /* phones: half rate while nothing is moving but leaves and water */
      if (small && !drag && film < 0 && scrollY === seen && zone === 'story' && (odd = !odd)) return; seen = scrollY;
      if (!update(dt, clock)) { frames = 0; return; }
      G.render(clock);
      /* if the device is struggling, draw fewer pixels and less grass rather than stutter */
      if (++frames > 20 && checked < 3) { slowSum += real; if (frames === 70) { frames = 0; checked++; if (slowSum / 50 > 30) { slow++; const g = G.scene.userData.grass; g.count = Math.floor(g.count * 0.65); measure(); } slowSum = 0; } }
    }
    let slowSum = 0, lost = false, seen = -1, odd = false;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; canvas.classList.remove('on'); root.classList.remove('ready'); });
    canvas.addEventListener('webglcontextrestored', () => { lost = false; G.restore(); canvas.classList.add('on'); root.classList.add('ready'); });
    const settle = (t = 3) => { measure(); if (!window.TEST) return; for (let i = 0; i < 90; i++) update(0.05, t); G.render(t); };
    if (window.TEST) window.rig = { G, update, roll, cur, eye, at: s => { roll(true); for (let i = 0; i < s / 0.05; i++) update(0.05, i * 0.05); G.render(s); } };
    const ink = () => G.scene.userData.ink.color.set(isDark() ? '#fbefc6' : '#12352a'); ink(); night.addEventListener('change', ink); new MutationObserver(ink).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    measure(); update(0, 0); G.render(0);
    canvas.classList.add('on'); root.classList.add('ready');
    addEventListener('resize', measure); new ResizeObserver(measure).observe(document.body); document.fonts?.ready.then(measure);
    if (window.TEST) window.settle = settle; else requestAnimationFrame(frame);
  }
  if (window.TEST) boot(); else requestAnimationFrame(() => setTimeout(boot, 40));
}
