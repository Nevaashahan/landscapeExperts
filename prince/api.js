/* api.js
   Every conversation the admin page has with the server is in this one file, so it can be pointed somewhere else later
   (for example at Amazon S3 for the photos and videos) without touching the screens. */
window.LX_API ||= (() => {
  'use strict';
  const fail = (code, message) => Object.assign(new Error(message), { code });
  async function ask(way, at, body) {
    let r; try { r = await fetch(`api/${at}`, { method: way, headers: { 'X-LX': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body), credentials: 'same-origin' }); } catch { throw fail(0, 'No connection. Check your internet and try again.'); }
    const d = await r.json().catch(() => null); if (!r.ok) throw fail(r.status, d?.error || 'Something went wrong. Please try again.'); return d;
  }
  return {
    me: () => ask('GET', 'me'), all: () => ask('GET', 'all'),
    setup: (code, user, pass) => ask('POST', 'setup', { code, user, pass }), login: (user, pass) => ask('POST', 'login', { user, pass }), logout: () => ask('POST', 'logout', {}), password: (now, next) => ask('POST', 'password', { now, next }),
    saveProject: p => (p.id ? ask('PUT', `projects/${p.id}`, p) : ask('POST', 'projects', p)), dropProject: id => ask('DELETE', `projects/${id}`), order: ids => ask('POST', 'order', { ids }),
    saveReview: r => (r.id ? ask('PUT', `reviews/${r.id}`, r) : ask('POST', 'reviews', r)), dropReview: id => ask('DELETE', `reviews/${id}`), saveRating: r => ask('PUT', 'rating', r),
    media: name => `../media/${name}`,
    /* sends one photo or video and reports how far it has got, from 0 to 1 */
    upload: (blob, kind, tell, stop) => new Promise((ok, bad) => {
      const x = new XMLHttpRequest(); x.open('PUT', `api/${kind}`); x.setRequestHeader('X-LX', '1'); x.setRequestHeader('Content-Type', 'application/octet-stream'); x.upload.onprogress = e => { if (e.lengthComputable) tell?.(e.loaded / e.total); };
      x.onload = () => { let d = null; try { d = JSON.parse(x.responseText); } catch { /* not ours */ } if (x.status === 201 && d?.name) ok(d.name); else bad(fail(x.status, d?.error || 'The upload did not work. Please try again.')); };
      x.onerror = () => bad(fail(0, 'The connection dropped. Please try again.')); x.onabort = () => bad(fail(-1, 'Stopped')); stop?.(() => x.abort()); x.send(blob);
    })
  };
})();
