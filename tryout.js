/* tryout.js: only does something on GitHub Pages, which has no server to check a password or save anything.
   It stands in for the server: what is added is kept in this one browser and nobody else sees it. Visitors who never
   signed in to the try-out get the plain website. Delete this file and its line in index.html once the real server is used. */
(() => {
  'use strict'; if (!/\.github\.io$/.test(location.hostname)) return;
  const flag = (k, v) => { try { if (v === undefined) return localStorage.getItem(k) === '1'; if (v) localStorage.setItem(k, '1'); else localStorage.removeItem(k); } catch { /* not allowed here */ } return !!v; };
  const home = new URL('.', document.currentScript.src).href, copy = v => JSON.parse(JSON.stringify(v)), id = () => Math.random().toString(16).slice(2, 10) + Date.now().toString(16).slice(-8), month = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  const START = { rating: { value: 5, count: 4, when: '2026-12' }, projects: [], reviews: [{ id: 'sample-review', name: 'Sample customer', stars: 5, text: 'This is a made-up review to show how it works. When a real customer writes one on your website, it waits here until you press Show.', from: 'website', when: month(), link: '', shown: false, waiting: true }] };
  let data = null, db = null, inside = flag('lx-in'); const urls = new Map(), memory = new Map();
  /* saved in the browser if it allows that, otherwise just until the page is closed */
  const ready = (async () => {
    try { db = await new Promise((ok, bad) => { const q = indexedDB.open('lx-tryout', 1); q.onupgradeneeded = () => { q.result.createObjectStore('text'); q.result.createObjectStore('files'); }; q.onsuccess = () => ok(q.result); q.onerror = q.onblocked = () => bad(q.error); }); } catch { db = null; }
    data = (await get('text', 'data')) || copy(START); for (const n of new Set(data.projects.flatMap(p => p.media.flatMap(m => [m.full, m.small])))) if (n && !n.endsWith('.webp')) { const b = await get('files', n); if (b) urls.set(n, URL.createObjectURL(b)); }
  })();
  const run = (box, mode, fn) => new Promise((ok, bad) => { const t = db.transaction(box, mode), q = fn(t.objectStore(box)); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => bad(t.error); });
  async function get(box, key) { if (!db) return memory.get(box + key); try { return await run(box, 'readonly', s => s.get(key)); } catch { return undefined; } }
  async function put(box, key, v) { if (!db) { memory.set(box + key, v); return; } try { await run(box, 'readwrite', s => s.put(v, key)); } catch { memory.set(box + key, v); } }
  const save = async out => { await put('text', 'data', data); return copy(out ?? { ok: true }); }, find = (list, i) => { const o = list.find(x => x.id === i); if (!o) throw new Error('That one has already been deleted.'); return o; };
  const API = {
    demo: true,
    me: async () => { await ready; return { ready: true, in: inside, user: 'demo', maxVideo: 100 }; }, login: async () => { await ready; inside = flag('lx-in', true); flag('lx-tester', true); return { user: 'demo' }; }, setup: async () => ({ user: 'demo' }), logout: async () => { inside = flag('lx-in', false); }, password: async () => { throw new Error('This is a try-out, so the password can\'t be changed here.'); },
    all: async () => { await ready; return copy(data); }, content: async () => { if (!flag('lx-tester')) return null; await ready; return copy({ google: false, rating: data.rating, projects: data.projects.filter(p => p.shown && p.media.length), reviews: data.reviews.filter(r => r.shown) }); },
    saveProject: async p => { p = copy(p); if (p.id) return save(Object.assign(find(data.projects, p.id), p)); p.id = id(); data.projects.unshift(p); return save(p); }, dropProject: async i => { data.projects.splice(data.projects.indexOf(find(data.projects, i)), 1); return save(); }, order: async ids => { data.projects.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); return save(); },
    saveReview: async r => { r = copy(r); if ((r.name || '').trim().length < 2) throw new Error('The name is too short.'); if ((r.text || '').trim().length < 2) throw new Error('The review is too short.'); r.waiting = false; if (r.id) return save(Object.assign(find(data.reviews, r.id), r)); r.id = id(); data.reviews.unshift(r); return save(r); }, dropReview: async i => { data.reviews.splice(data.reviews.indexOf(find(data.reviews, i)), 1); return save(); },
    saveRating: async r => { const value = Math.round(+r.value * 10) / 10, count = Math.round(+r.count); if (!(value >= 1 && value <= 5)) throw new Error('The rating should be between 1.0 and 5.0.'); if (!(count >= 1)) throw new Error('The number of reviews should be a whole number.'); data.rating = { value, count, when: month() }; return save(data.rating); },
    sendReview: async r => { await ready; data.reviews.unshift({ id: id(), name: r.name.trim(), stars: r.stars, text: r.text.trim(), from: 'website', when: month(), link: '', shown: false, waiting: true }); return save(); }, google: async () => null,
    media: n => (n.endsWith('.webp') ? home + n : urls.get(n) || ''),
    upload: async (blob, kind, tell) => { for (let i = 1; i <= 8; i++) { await new Promise(r => setTimeout(r, 45)); tell?.(i / 8); } const n = `${id()}.${kind === 'photo' ? 'jpg' : 'mp4'}`; await put('files', n, blob); urls.set(n, URL.createObjectURL(blob)); return n; }
  };
  window.LX_API = API;
})();
