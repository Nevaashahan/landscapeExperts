/* admin.js
   The screens: sign in, projects, one project, reviews. Text typed by people is only ever added as text, never as HTML. */
(() => {
  'use strict';
  const api = window.LX_API, app = document.getElementById('app'), toastBox = document.getElementById('toast'), site = window.LX_SITE || '../';
  const SERVICES = { design: 'Design', dig: 'Excavation', water: 'Irrigation', build: 'Construction', lawn: 'Lawn', care: 'Garden care' }, FROM = { google: 'Google', facebook: 'Facebook', message: 'Email or message', person: 'In person', website: 'Your website' };
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  let data = null, user = '', maxVideo = 300, here = '', dirty = false, leave = null;

  /* ---------- building blocks ---------- */
  function h(tag, props, ...kids) {
    if (props === null || props === undefined || typeof props !== 'object' || props.nodeType || Array.isArray(props)) { kids.unshift(props); props = {}; }
    const [name, ...cls] = tag.split('.'), el = document.createElement(name || 'div'), late = {}; if (cls.length) el.className = cls.join(' ');
    for (const [k, v] of Object.entries(props)) { if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'value' || k === 'checked' || k === 'muted') late[k] = v; else if (k === 'class') el.className += ` ${v}`; else el.setAttribute(k, v === true ? '' : v); }
    const put = k => { if (k === null || k === undefined || k === false) return; if (Array.isArray(k)) k.forEach(put); else el.append(k.nodeType ? k : String(k)); }; kids.forEach(put); return Object.assign(el, late);
  }
  const line = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICONS = { plus: line('<path d="M12 5v14M5 12h14"/>'), up: line('<path d="M12 19V5M6 11l6-6 6 6"/>'), down: line('<path d="M12 5v14M6 13l6 6 6-6"/>'), left: line('<path d="M19 12H5M11 6l-6 6 6 6"/>'), right: line('<path d="M5 12h14M13 6l6 6-6 6"/>'), bin: line('<path d="M4 7h16M9 7V4.500h6V7M6.500 7l1 13h9l1-13M10 11v5.500M14 11v5.500"/>'), photos: line('<rect x="3" y="5" width="18" height="14" rx="2.500"/><circle cx="8.500" cy="10" r="1.600"/><path d="M4 17.500l5-4.500 3.500 3 3.500-4 4.500 5"/>'), star: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.500l2.900 6.300 6.900.8-5.100 4.700 1.400 6.800L12 17.700l-6.100 3.400 1.400-6.800L2.200 9.600l6.900-.8z"/></svg>' };
  const icon = name => { const t = document.createElement('template'); t.innerHTML = ICONS[name]; return t.content.firstChild; };
  const iconBtn = (name, label, onclick, more = {}) => h('button.icon', { type: 'button', 'aria-label': label, title: label, onclick, ...more }, icon(name));
  const stars = n => h('span.stars', { role: 'img', 'aria-label': `${n} out of 5 stars` }, [1, 2, 3, 4, 5].map(i => { const s = icon('star'); if (i > n) s.setAttribute('class', 'no'); return s; }));
  const field = (label, control, hint) => h('label.f', h('span', label), control, hint && h('span.hint', hint));
  const when = m => (m ? `${MONTHS[+m.slice(5) - 1]} ${m.slice(0, 4)}` : ''), many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
  let toastEnd; function toast(text, link) { toastBox.replaceChildren(text, ...(link ? [link] : [])); toastBox.classList.add('on'); clearTimeout(toastEnd); toastEnd = setTimeout(() => toastBox.classList.remove('on'), link ? 7000 : 4500); }
  const seeSite = (hash, text = 'See it') => h('a', { href: site + hash, target: '_blank', rel: 'noopener', onclick: window.LX_SEE ? e => { e.preventDefault(); window.LX_SEE(hash); } : undefined }, text);

  /* a small window; resolves with whatever finish() is given, or null when it is closed */
  function windowed(make) { return new Promise(ok => { let out = null; const d = h('dialog'), finish = v => { out = v; d.close(); }; d.append(make(finish)); d.addEventListener('close', () => { d.remove(); ok(out); }); document.body.append(d); d.showModal(); }); }
  const ask = (title, text, yes, no = 'Cancel') => windowed(done => h('form', { onsubmit: e => { e.preventDefault(); done(true); } }, h('h2', title), text && h('p', text), h('div.acts', h('button.btn.red', yes), h('button.btn.line', { type: 'button', onclick: () => done(null) }, no))));
  /* month and year as two lists: the browser's own month box is missing on Macs and in Firefox */
  function monthPick(value, change) {
    const now = new Date().getFullYear(), y0 = value ? +value.slice(0, 4) : 0, years = Array.from({ length: 31 }, (_, i) => now - i); if (y0 && !years.includes(y0)) years.push(y0);
    const m = h('select.box', { 'aria-label': 'Month', value: value ? value.slice(5) : '' }, h('option', { value: '' }, 'Month'), MONTHS.map((n, i) => h('option', { value: String(i + 1).padStart(2, '0') }, n))), y = h('select.box', { 'aria-label': 'Year', value: value ? value.slice(0, 4) : '' }, h('option', { value: '' }, 'Year'), years.map(n => h('option', { value: String(n) }, n)));
    const tell = () => { if (m.value && !y.value) y.value = String(now); change(m.value && y.value ? `${y.value}-${m.value}` : ''); }; m.addEventListener('change', tell); y.addEventListener('change', tell); return h('div.two', m, y);
  }
  function password(label, id, auto) { const i = h('input.box', { id, name: id, type: 'password', autocomplete: auto, required: true, maxlength: 200 }), b = h('button', { type: 'button', 'aria-label': 'Show the password', onclick: () => { const on = i.type === 'password'; i.type = on ? 'text' : 'password'; b.textContent = on ? 'Hide' : 'Show'; b.setAttribute('aria-label', on ? 'Hide the password' : 'Show the password'); i.focus(); } }, 'Show'); return { el: h('div.f', h('label', { for: id }, h('b', label)), h('div.pass', i, b)), input: i }; }
  /* runs a save; shows what went wrong, and asks to sign in again when the 30 days are over */
  async function attempt(fn, show = m => toast(m)) { try { return { ok: await fn() }; } catch (e) { if (e.code === 401 && data) { await signInAgain(); show('You are signed in again. Please try once more.'); } else show(e.message); return { error: e }; } }
  async function busy(button, text, fn) { const was = [...button.childNodes]; button.disabled = true; button.replaceChildren(text); try { return await fn(); } finally { button.disabled = false; button.replaceChildren(...was); } }

  /* ---------- sign in ---------- */
  function signInForm(done, first) {
    const demo = api.demo, name = h('input.box', { id: 'user', name: 'username', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', required: true, maxlength: 40, value: demo ? 'demo' : '', readonly: demo }), pass = password('Password', 'pass', first ? 'new-password' : 'current-password'), code = first && h('input.box', { id: 'code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', required: true, placeholder: 'ABCDE-12345' }), err = h('p.err', { role: 'alert' }), go = h('button.btn', first ? 'Save and sign in' : 'Sign in'); if (demo) { pass.input.value = 'try-it-out'; pass.input.readOnly = true; }
    return h('form', { novalidate: true, onsubmit: async e => { e.preventDefault(); err.textContent = ''; const empty = [code, name, pass.input].find(i => i && !i.value.trim()); if (empty) { err.textContent = 'Please fill in every box.'; empty.focus(); return; } await busy(go, 'One moment…', async () => { try { const r = first ? await api.setup(code.value, name.value, pass.input.value) : await api.login(name.value, pass.input.value); user = r.user; await done(); } catch (x) { err.textContent = x.message; pass.input.select(); } }); } },
      h('picture', h('source', { media: '(prefers-color-scheme: dark)', srcset: '../logo-light.png' }), h('img.logo', { src: '../logo.png', width: 320, height: 96, alt: 'Landscape Experts' })), h('h1', first ? 'Choose your login' : 'Sign in'), h('p', first ? 'You only do this once. The setup code was shown where the website was started.' : demo ? 'This is a try-out, so the login is filled in for you. Just press Sign in. What you add is kept in this browser only.' : 'Add projects and reviews to your website.'),
      first && field('Setup code', code), field('Username', name), pass.el, first && h('p.hint', 'At least 10 characters. Three or four words together are strong and easy to remember.'), err, go);
  }
  function door(first) { document.body.classList.remove('has-foot'); app.replaceChildren(h('main.door', h('figure', h('img', { src: 'welcome.webp', width: 1100, height: 803, alt: '' })), signInForm(open, first))); app.querySelector(first ? '#code' : '#user').focus({ preventScroll: true }); }
  const signInAgain = () => windowed(done => signInForm(async () => done(true)));

  /* ---------- frame round every screen ---------- */
  function frame(tab, ...body) {
    const waiting = data.reviews.filter(r => r.waiting).length;
    app.replaceChildren(h('header.bar', h('a.mark', { href: '#projects', 'aria-label': 'Landscape Experts admin' }, h('img', { src: '../logo-light.png', width: 320, height: 96, alt: '' })), h('nav.tabs', { 'aria-label': 'Admin' }, h('a', { href: '#projects', 'aria-current': tab === 'projects' && 'page' }, 'Projects'), h('a', { href: '#reviews', 'aria-current': tab === 'reviews' && 'page' }, 'Reviews', waiting > 0 && h('b', { 'aria-label': `${waiting} new` }, waiting))),
      h('div.end', seeSite('', 'View website'), h('button', { type: 'button', onclick: async () => { if (dirty && !(await ask('Leave without saving?', 'What you changed on this project will be lost.', 'Leave', 'Keep editing'))) return; dirty = false; await attempt(() => api.logout()); data = null; door(false); } }, 'Sign out'))), h('main.wrap', api.demo && h('p.trial', 'Try-out: what you add shows only in this browser, on this device.'), ...body)); scrollTo(0, 0); app.querySelector('h1')?.focus({ preventScroll: true });
  }
  const signedAs = () => h('p.hint', { class: 'group' }, `Signed in as ${user}. `, h('a', { href: '#password', onclick: e => { e.preventDefault(); changePassword(); } }, 'Change password'));
  function changePassword() { return windowed(done => { const a = password('Current password', 'now', 'current-password'), b = password('New password', 'next', 'new-password'), err = h('p.err', { role: 'alert' }), go = h('button.btn', 'Change password'); return h('form', { novalidate: true, onsubmit: e => { e.preventDefault(); err.textContent = ''; busy(go, 'Saving…', async () => { const r = await attempt(() => api.password(a.input.value, b.input.value), m => { err.textContent = m; }); if (!r.error) { done(true); toast('Password changed. Other phones and computers are signed out.'); } }); } }, h('h2', 'Change password'), a.el, b.el, h('p.hint', 'At least 10 characters. Three or four words together are strong and easy to remember.'), err, h('div.acts', go, h('button.btn.line', { type: 'button', onclick: () => done(null) }, 'Cancel'))); }); }

  /* ---------- projects ---------- */
  function projects() {
    const list = data.projects, add = () => h('a.btn', { href: '#new' }, icon('plus'), 'Add a project');
    const row = (p, i) => {
      const photos = p.media.filter(m => m.kind === 'photo').length, videos = p.media.length - photos, cover = p.media[0], live = p.shown && p.media.length > 0;
      const move = async by => { const ids = list.map(x => x.id); ids.splice(i + by, 0, ids.splice(i, 1)[0]); const old = list.slice(); list.splice(i + by, 0, list.splice(i, 1)[0]); projects(); app.querySelectorAll('.job')[i + by]?.querySelector(by < 0 ? '.icon' : '.icon:last-child')?.focus(); if ((await attempt(() => api.order(ids))).error) { data.projects = old; projects(); } };
      const flip = h('input', { type: 'checkbox', role: 'switch', checked: live, disabled: !p.media.length, onchange: async () => { const r = await attempt(() => api.saveProject({ ...p, shown: flip.checked })); if (r.error) flip.checked = !flip.checked; else { Object.assign(p, r.ok); projects(); toast(p.shown ? 'It is on the website now.' : 'Hidden from the website.', p.shown && seeSite('#work')); } } });
      return h('li.job', { class: live ? '' : 'off' }, cover ? (cover.small ? h('img.pic', { src: api.media(cover.small), alt: '', loading: 'lazy' }) : h('video.pic', { src: api.media(cover.full), preload: 'metadata', muted: true })) : h('div.pic', 'No photos'),
        h('div.what', h('h2', p.title), h('p', [p.suburb, when(p.done)].filter(Boolean).join(', ') || 'No suburb or date yet'), h('p.hint', p.media.length ? [photos && many(photos, 'photo'), videos && many(videos, 'video')].filter(Boolean).join(', ') : 'Add a photo and it can go on the website.'), h('label.switch', flip, live ? 'On the website' : 'Hidden')),
        h('div.acts', h('a.btn.line', { href: `#project-${p.id}`, 'aria-label': `Edit ${p.title}` }, 'Edit'), iconBtn('up', `Move ${p.title} up`, () => move(-1), { disabled: i === 0 }), iconBtn('down', `Move ${p.title} down`, () => move(1), { disabled: i === list.length - 1 })));
    };
    frame('projects', h('div.head', h('h1', { tabindex: -1 }, 'Projects'), list.length > 0 && add()),
      list.length ? [h('p.hint', 'The website shows them in this order. Use the arrows to move your best work to the top.'), h('br'), h('ol.jobs', list.map(row))] : h('div.none', h('h2', 'Show people your work'), h('p', 'Pick some photos or a video of a finished job, write a line or two about it and press Save. It appears on the website straight away.'), add()), signedAs());
  }

  /* ---------- photos and videos: made smaller here first, so uploads are quick and hidden location data is left out ---------- */
  const draw = (src, w, k, max, q) => new Promise((ok, bad) => { const f = Math.min(1, max / Math.max(w, k)), c = h('canvas', { width: Math.max(1, Math.round(w * f)), height: Math.max(1, Math.round(k * f)) }), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); c.toBlob(b => (b ? ok({ blob: b, w: c.width, h: c.height }) : bad(new Error('This photo could not be read.'))), 'image/jpeg', q); });
  async function shrink(file) {
    let src, w, k; try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); w = src.width; k = src.height; } catch { const url = URL.createObjectURL(file); try { src = h('img', { src: url }); await src.decode(); w = src.naturalWidth; k = src.naturalHeight; } catch { throw new Error(/hei[cf]/i.test(file.type + file.name) ? 'This is an iPhone HEIC photo and this browser can\'t open it. Add it from the iPhone itself, or save it as a JPG first.' : 'This photo could not be opened. Try a JPG or PNG.'); } finally { setTimeout(() => URL.revokeObjectURL(url), 4000); } }
    const full = await draw(src, w, k, 2000, 0.84), small = await draw(src, w, k, 900, 0.8); src.close?.(); return { full: full.blob, small: small.blob, w: full.w, h: full.h };
  }
  /* size, length and a still picture from a video; some browsers cannot open some videos, so this never blocks the upload */
  function peek(file) {
    return new Promise(ok => {
      const v = h('video', { muted: true, playsinline: true, preload: 'auto' }), url = URL.createObjectURL(file), out = { w: 0, h: 0, seconds: 0, still: null, plays: false }; let over = false; const end = () => { if (over) return; over = true; clearTimeout(late); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); ok(out); }, late = setTimeout(end, 15000);
      v.onerror = end; v.onloadedmetadata = () => { out.w = v.videoWidth; out.h = v.videoHeight; out.seconds = isFinite(v.duration) ? v.duration : 0; out.plays = out.w > 0; if (!out.plays) return end(); const jump = () => { v.pause(); v.currentTime = Math.min(1, out.seconds / 3); }; (v.play() || Promise.reject()).then(jump, jump); };     // iPhones only give a picture once the video has been started
      v.onseeked = async () => { try { out.still = (await draw(v, v.videoWidth, v.videoHeight, 1200, 0.8)).blob; } catch { /* no still, the video itself is shown */ } end(); }; v.src = url;
    });
  }
  async function newerFormat(file) { try { const step = 2 ** 21, text = async b => new TextDecoder('latin1').decode(await b.arrayBuffer()); return /hvc1|hev1/.test(await text(file.slice(0, step)) + await text(file.slice(Math.max(0, file.size - step)))); } catch { return false; } }

  /* ---------- one project ---------- */
  const DRAFT = 'lx-draft', keep = v => { try { if (v) localStorage.setItem(DRAFT, JSON.stringify(v)); else localStorage.removeItem(DRAFT); } catch { /* private window */ } }, kept = () => { try { return JSON.parse(localStorage.getItem(DRAFT)); } catch { return null; } };
  function editor(p) {
    const fresh = !p, old = fresh && kept(), d = { title: '', suburb: '', done: '', did: [], text: '', shown: true, ...(old || p || {}) }, items = (d.media || []).map(m => ({ ...m, ready: true })), queue = []; let running = 0, closed = false; const stops = new Set();
    const plain = () => ({ ...(p ? { id: p.id } : {}), title: d.title, suburb: d.suburb, done: d.done, did: d.did, text: d.text, shown: d.shown, media: items.filter(m => m.ready).map(({ kind, full, small, w, h: k, text, seconds }) => ({ kind, full, small, w, h: k, text: text || '', seconds })) });
    const changed = () => { dirty = true; if (fresh) keep(plain()); };
    const tiles = h('ul.tiles'), say = h('p.say', { role: 'status' }), title = h('input.box', { id: 'title', maxlength: 90, value: d.title, autocomplete: 'off', placeholder: 'Sandstone courtyard', oninput: () => { d.title = title.value; title.removeAttribute('aria-invalid'); changed(); } });

    function tile(m) {
      const pic = h('div.pic'), note = h('p.note.err', { role: 'alert' }), again = h('button.btn.line.again', { type: 'button', hidden: true, onclick: () => { m.error = ''; start(m); } }, 'Try again'), go = h('div.go', { hidden: true }), words = h('textarea.box', { maxlength: 300, rows: 2, placeholder: m.kind === 'video' ? 'What does this video show?' : 'What does this photo show?', 'aria-label': m.kind === 'video' ? 'What does this video show?' : 'What does this photo show?', value: m.text || '', oninput: () => { m.text = words.value; changed(); } });
      const shift = by => { const i = items.indexOf(m), j = i + by; if (j < 0 || j >= items.length) return; items.splice(j, 0, items.splice(i, 1)[0]); changed(); arrange(); };
      m.acts = [iconBtn('left', 'Move earlier', () => { shift(-1); m.acts[0].focus(); }), iconBtn('right', 'Move later', () => { shift(1); m.acts[1].focus(); }), iconBtn('bin', 'Remove', () => { m.stop?.(); m.gone = true; items.splice(items.indexOf(m), 1); changed(); arrange(); })]; m.cover = h('span.tag', 'Cover');
      m.paint = () => { const src = m.view || (m.small ? api.media(m.small) : ''), media = src ? h('img', { src, alt: '' }) : m.kind === 'video' && m.full ? h('video', { src: api.media(m.full), muted: true, preload: 'metadata' }) : null; pic.replaceChildren(...[media, m.cover, m.kind === 'video' && h('span.tag.vid', m.seconds ? `Video ${Math.floor(m.seconds / 60)}:${String(Math.round(m.seconds % 60)).padStart(2, '0')}` : 'Video'), go].filter(Boolean)); };
      m.tell = (text, part) => { go.hidden = !text; if (text) { if (!go.firstChild) go.append('', h('progress', { max: 1 })); go.firstChild.textContent = text; if (part === undefined) go.lastChild.removeAttribute('value'); else go.lastChild.value = part; } note.textContent = m.error || ''; if (!m.error && m.note) note.textContent = m.note; note.classList.toggle('err', !!m.error); again.hidden = !m.error || m.final; };
      m.node = h('li.tile', pic, words, h('div', note, again, h('div.acts', m.acts))); m.paint(); m.tell(''); return m.node;
    }
    function arrange() { tiles.replaceChildren(...items.map((m, i) => { const n = m.node || tile(m); m.cover.hidden = i > 0; m.acts[0].disabled = i === 0; m.acts[1].disabled = i === items.length - 1; return n; })); status(); }
    const busyOnes = () => items.filter(m => !m.ready && !m.error).length, failed = () => items.filter(m => m.error).length;
    function status(text) { const n = busyOnes(), f = failed(); say.textContent = text ?? (n ? `Uploading ${many(n, 'file')}. You can keep typing.` : f ? `${many(f, 'file')} did not upload.` : dirty ? 'Not saved yet.' : ''); }

    /* two at a time, so a phone on mobile data copes */
    function start(m) { m.error = ''; m.ready = false; m.tell('Waiting…'); queue.push(m); status(); pump(); }
    function pump() { while (running < 2 && queue.length) { const m = queue.shift(); if (m.gone || closed) continue; running++; work(m).catch(e => { if (!m.gone) { m.error = e.message; m.tell(''); } }).finally(() => { running--; status(); pump(); }); } }
    async function work(m) {
      const send = (blob, kind, from, to) => api.upload(blob, kind, v => m.tell(v < 1 ? `Uploading ${Math.round((from + (to - from) * v) * 100)}%` : 'Finishing…', from + (to - from) * v), stop => { m.stop = stop; stops.add(stop); }); m.tell('Getting it ready…');
      if (m.kind === 'photo') { let s; try { s = await shrink(m.file); } catch (e) { m.final = true; throw e; } if (m.gone) return; m.w = s.w; m.h = s.h; if (m.view) URL.revokeObjectURL(m.view); m.view = URL.createObjectURL(s.small); m.paint(); m.small = await send(s.small, 'photo', 0, 0.2); m.full = await send(s.full, 'photo', 0.2, 1); }
      else { const v = await peek(m.file); if (m.gone) return; Object.assign(m, { w: v.w, h: v.h, seconds: Math.round(v.seconds) }); if (v.still) { m.view = URL.createObjectURL(v.still); m.paint(); } if (await newerFormat(m.file)) m.note = 'Some older computers can\'t play this kind of video. For next time, set the iPhone camera format to Most Compatible.'; else if (!v.plays) m.note = 'This browser can\'t play this video, so some visitors may not see it. MP4 works best.'; m.small = v.still ? await send(v.still, 'photo', 0, 0.05) : ''; m.full = await send(m.file, 'video', 0.05, 1); }
      m.ready = true; m.stop = null; m.file = null; m.tell(''); m.paint(); changed();
    }
    function add(files) {
      for (const file of files) {
        const video = /^video\//.test(file.type) || /\.(mp4|mov|m4v|webm)$/i.test(file.name), photo = !video && (/^image\//.test(file.type) || /\.(jpe?g|png|webp|hei[cf])$/i.test(file.name)); if (items.length >= 60) { toast('A project can have up to 60 photos and videos.'); break; }
        const m = { kind: video ? 'video' : 'photo', file, text: '' }; items.push(m); tile(m); if (!video && !photo) { m.error = `${file.name} is not a photo or video.`; m.final = true; m.tell(''); } else if (video && file.size > maxVideo * 1048576) { m.error = `This video is ${Math.round(file.size / 1048576)} MB. The limit is ${maxVideo} MB. A clip under a minute works best.`; m.final = true; m.tell(''); } else start(m);
      } changed(); arrange();
    }
    const input = h('input', { type: 'file', id: 'files', multiple: true, accept: 'image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm', onchange: () => { add([...input.files]); input.value = ''; } }), drop = h('label.drop', { for: 'files' }, input, icon('photos'), h('b', 'Add photos and videos'), h('span.hint', 'Pick as many as you like, or drop them here.'));
    const over = e => { if (!e.dataTransfer?.types?.includes('Files')) return; e.preventDefault(); drop.classList.toggle('over', e.type === 'dragover'); if (e.type === 'drop') add([...e.dataTransfer.files]); };

    async function save() {
      say.classList.remove('err'); if (!d.title.trim()) { title.setAttribute('aria-invalid', 'true'); title.focus(); say.classList.add('err'); return status('Give the project a name first.'); }
      await busy(saveBtn, 'Saving…', async () => {
        while (busyOnes()) { status(`Waiting for ${many(busyOnes(), 'file')} to upload, then it saves by itself.`); await new Promise(r => setTimeout(r, 300)); if (closed) return; }
        if (failed()) { say.classList.add('err'); return status(`${many(failed(), 'file')} did not upload. Try again or remove ${failed() === 1 ? 'it' : 'them'}, then save.`); }
        const r = await attempt(() => api.saveProject(plain()), m => { say.classList.add('err'); status(m); }); if (r.error) return; if (fresh) { data.projects.unshift(r.ok); keep(null); } else Object.assign(p, r.ok);
        dirty = false; location.hash = '#projects'; const live = r.ok.shown && r.ok.media.length; toast(live ? 'Saved. It is on the website now.' : r.ok.media.length ? 'Saved, but hidden from the website.' : 'Saved. Add a photo and it can go on the website.', live && seeSite('#work'));
      });
    }
    const saveBtn = h('button.btn', { type: 'button', onclick: save }, 'Save project');
    frame('projects', h('button.back', { type: 'button', onclick: () => { location.hash = '#projects'; } }, icon('left'), 'All projects'), h('div.head', h('h1', { tabindex: -1 }, fresh ? 'New project' : 'Edit project')),
      old && h('p.law', 'We kept what you had started. ', h('a', { href: '#new', onclick: e => { e.preventDefault(); keep(null); dirty = false; route(); } }, 'Start again instead')), old && h('br'),
      h('div.edit', h('section', { 'aria-label': 'Photos and videos' }, drop, tiles), h('section.side', { 'aria-label': 'About the project' }, field('Project name', title),
        field('Suburb', h('input.box', { id: 'suburb', maxlength: 60, value: d.suburb, autocomplete: 'off', placeholder: 'Burnside', oninput: e => { d.suburb = e.target.value; changed(); } })), h('div.f', h('span', 'Finished'), monthPick(d.done, v => { d.done = v; changed(); })),
        h('fieldset', h('legend', h('b', 'What did you do?')), h('div.pick', Object.entries(SERVICES).map(([k, n]) => h('label', h('input', { type: 'checkbox', checked: d.did.includes(k), onchange: e => { d.did = Object.keys(SERVICES).filter(s => (s === k ? e.target.checked : d.did.includes(s))); changed(); } }), n)))),
        field('Description', h('textarea.box', { id: 'text', maxlength: 3000, value: d.text, placeholder: 'What was there before, what the customer wanted and what you built.', oninput: e => { d.text = e.target.value; changed(); } })),
        h('label.switch', h('input', { type: 'checkbox', role: 'switch', checked: d.shown, onchange: e => { d.shown = e.target.checked; changed(); } }), 'Show it on the website'))));
    app.append(h('div.foot', h('div', saveBtn, h('button.btn.line', { type: 'button', onclick: () => { location.hash = '#projects'; } }, 'Cancel'), say, !fresh && h('button.btn.red', { type: 'button', onclick: async () => { if (!(await ask('Delete this project?', `"${p.title}" and its photos and videos will be gone for good. To take it off the website but keep it, switch it to hidden instead.`, 'Delete it', 'Keep it'))) return; if ((await attempt(() => api.dropProject(p.id))).error) return; data.projects.splice(data.projects.indexOf(p), 1); dirty = false; location.hash = '#projects'; toast('Project deleted.'); } }, 'Delete'))));
    document.body.classList.add('has-foot'); if (old) dirty = true; arrange(); for (const e of ['dragover', 'dragleave', 'drop']) app.addEventListener(e, over);
    leave = () => { closed = true; for (const s of stops) s(); for (const m of items) if (m.view) URL.revokeObjectURL(m.view); for (const e of ['dragover', 'dragleave', 'drop']) app.removeEventListener(e, over); document.body.classList.remove('has-foot'); if (fresh && dirty === false) keep(null); };
  }

  /* ---------- reviews ---------- */
  function reviews() {
    const list = data.reviews, fresh = list.filter(r => r.waiting), shown = list.filter(r => !r.waiting && r.shown), hidden = list.filter(r => !r.waiting && !r.shown);
    const set = async (r, on) => { const x = await attempt(() => api.saveReview({ ...r, shown: on })); if (x.error) return; Object.assign(r, x.ok); reviews(); toast(on ? 'It is on the website now.' : 'Hidden from the website.', on && seeSite('#reviews')); };
    const card = r => h('article.rev', { class: r.waiting ? 'new' : r.shown ? '' : 'off' }, h('header', h('h3', r.name), stars(r.stars), h('span.hint', [FROM[r.from], when(r.when)].filter(Boolean).join(', '))), h('blockquote', r.text), h('div.acts', r.shown ? h('button.btn.line', { type: 'button', onclick: () => set(r, false) }, 'Hide') : h('button.btn', { type: 'button', onclick: () => set(r, true) }, 'Show on website'), r.from !== 'website' && h('button.btn.line', { type: 'button', onclick: () => editReview(r) }, 'Edit'),
      h('button.btn.red', { type: 'button', onclick: async () => { if (!(await ask('Delete this review?', r.from === 'website' ? 'Delete it only if it is spam, a fake or an insult. An honest bad review should stay up.' : 'It will be gone from here and from the website.', 'Delete it', 'Keep it'))) return; if ((await attempt(() => api.dropReview(r.id))).error) return; list.splice(list.indexOf(r), 1); reviews(); toast('Review deleted.'); } }, 'Delete')));
    const group = (name, items, extra) => items.length > 0 && h('section.group', h('h2', name), extra, h('div.cards', items.map(card))), g = data.rating;
    frame('reviews', h('div.head', h('h1', { tabindex: -1 }, 'Reviews'), h('button.btn', { type: 'button', onclick: () => editReview(null) }, icon('plus'), 'Add a review')),
      h('section.goog', { 'aria-label': 'Google rating' }, h('b', g.value.toFixed(1)), h('div', h('h2', `From ${many(g.count, 'Google review')}`), h('p', data.google ? 'This updates by itself from Google.' : `Last updated ${when(g.when)}. Change it when a new Google review comes in.`)), !data.google && h('button.btn', { type: 'button', onclick: editRating }, 'Update')),
      h('p.law', 'Show every real review, good or bad. Australian consumer law does not let a business hide honest bad reviews. Delete only spam, fakes and insults. ', h('a', { href: 'https://www.accc.gov.au/business/advertising-and-promotions/online-reviews-for-product-and-services', target: '_blank', rel: 'noopener' }, 'Read the ACCC rules')),
      group('New from your website', fresh, h('p.hint', 'People wrote these on your website. They stay private until you press Show.')), group('On the website', shown), group('Hidden', hidden), !list.length && h('div.group.none', h('h2', 'No reviews here yet'), h('p', 'When someone writes a review on your website, it appears here for you to check. You can also add one that came by email, Facebook or Google.')), signedAs());
  }
  function editReview(r) {
    return windowed(done => {
      const d = { name: '', stars: 5, text: '', from: 'google', when: '', link: '', shown: true, ...(r || {}) }, err = h('p.err', { role: 'alert' }), go = h('button.btn', 'Save review'), light = () => rate.querySelectorAll('label').forEach((l, i) => l.classList.toggle('lit', i < d.stars));
      const rate = h('div.rate', { role: 'radiogroup', 'aria-label': 'Stars' }, [1, 2, 3, 4, 5].map(n => h('label', h('input', { type: 'radio', name: 'stars', value: n, checked: n === d.stars, 'aria-label': many(n, 'star'), onchange: () => { d.stars = n; light(); } }), icon('star')))); light();
      return h('form', { novalidate: true, onsubmit: e => { e.preventDefault(); err.textContent = ''; busy(go, 'Saving…', async () => { const x = await attempt(() => api.saveReview(d), m => { err.textContent = m; }); if (x.error) return; if (r) Object.assign(r, x.ok); else data.reviews.unshift(x.ok); done(true); reviews(); toast(x.ok.shown ? 'Saved. It is on the website now.' : 'Saved.', x.ok.shown && seeSite('#reviews')); }); } }, h('h2', r ? 'Edit review' : 'Add a review'), h('p.hint', 'Only real reviews, word for word, from people who are happy for you to share them.'),
        field('Customer name', h('input.box', { maxlength: 60, value: d.name, autocomplete: 'off', oninput: e => { d.name = e.target.value; } })), h('div.f', h('span', 'Stars'), rate), field('What they wrote', h('textarea.box', { maxlength: 3000, value: d.text, oninput: e => { d.text = e.target.value; } })),
        field('Where did it come from?', h('select.box', { value: d.from, onchange: e => { d.from = e.target.value; } }, ['google', 'facebook', 'message', 'person'].map(k => h('option', { value: k }, FROM[k])))), h('div.f', h('span', 'When (if you know)'), monthPick(d.when, v => { d.when = v; })), field('Link to it (if there is one)', h('input.box', { type: 'url', inputmode: 'url', maxlength: 500, value: d.link, placeholder: 'https://', oninput: e => { d.link = e.target.value; } })), err, h('div.acts', go, h('button.btn.line', { type: 'button', onclick: () => done(null) }, 'Cancel')));
    });
  }
  function editRating() { return windowed(done => { const g = data.rating, a = h('input.box', { type: 'number', inputmode: 'decimal', min: 1, max: 5, step: 0.1, value: g.value }), b = h('input.box', { type: 'number', inputmode: 'numeric', min: 1, step: 1, value: g.count }), err = h('p.err', { role: 'alert' }), go = h('button.btn', 'Save'); return h('form', { novalidate: true, onsubmit: e => { e.preventDefault(); busy(go, 'Saving…', async () => { const x = await attempt(() => api.saveRating({ value: a.value, count: b.value }), m => { err.textContent = m; }); if (x.error) return; data.rating = x.ok; done(true); reviews(); toast('Saved. The website shows the new rating.', seeSite('#reviews')); }); } }, h('h2', 'Google rating'), h('p.hint', 'Copy both numbers exactly as Google shows them today.'), h('div.two', field('Rating', a), field('Number of reviews', b)), err, h('div.acts', go, h('button.btn.line', { type: 'button', onclick: () => done(null) }, 'Cancel'))); }); }

  /* ---------- moving between screens ---------- */
  function route() { const at = location.hash.slice(1); leave?.(); leave = null; here = location.hash; if (at === 'reviews') return reviews(); if (at === 'new') return editor(null); const p = at.startsWith('project-') && data.projects.find(x => x.id === at.slice(8)); if (p) return editor(p); projects(); }
  addEventListener('hashchange', async () => { if (!data || location.hash === here) return; if (dirty) { const to = location.hash; history.replaceState(null, '', here || '#projects'); if (!(await ask('Leave without saving?', 'What you changed on this project will be lost.', 'Leave', 'Keep editing'))) return; dirty = false; location.hash = to; return; } route(); });
  addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });
  async function open() { const me = await api.me(); maxVideo = me.maxVideo || maxVideo; if (!me.ready) return door(true); if (!me.in) return door(false); user = me.user; data = await api.all(); route(); }
  open().catch(e => app.replaceChildren(h('div.wait', h('p', e.message), h('br'), h('button.btn', { type: 'button', onclick: () => location.reload() }, 'Try again'))));
})();
