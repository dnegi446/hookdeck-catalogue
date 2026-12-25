// HookDeck · tiny YouTube page reader (no API key). Reads public pages the same way a browser does.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const HEAD = { 'user-agent': UA, 'accept-language': 'en-IN,en;q=0.9' };
export const sleep = ms => new Promise(r => setTimeout(r, ms));
// Page fetch that follows redirects by hand and carries cookies across them. Some regions get bounced
// through a consent page; a plain fetch() drops the cookie on that hop and loops forever.
const jar = new Map([['CONSENT', 'YES+1'], ['SOCS', 'CAI']]);
const cookieHeader = () => [...jar].map(([k, v]) => k + '=' + v).join('; ');
export async function getHtml(url) {
  let status = 0, html = '', consentTries = 0; const orig = url;
  for (let hop = 0; hop < 8; hop++) {
    const r = await fetch(url, { headers: { ...HEAD, cookie: cookieHeader() }, redirect: 'manual', signal: AbortSignal.timeout(25000) });
    for (const c of (r.headers.getSetCookie?.() || [])) { const m = c.match(/^([^=]+)=([^;]*)/); if (m && m[2] !== 'deleted') jar.set(m[1], m[2]); }
    status = r.status;
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
      const next = new URL(r.headers.get('location'), url).href;
      if (/consent\.(youtube|google)\.com/.test(next)) {   // bounced to the consent page: say "accepted" in the cookie and ask for the original page again
        if (consentTries++ > 1) { html = ''; break; }
        jar.set('SOCS', 'CAESEwgDEgk0ODE3Nzk3MjQaAmVuIAEaBgiA_LyaBg'); jar.set('CONSENT', 'YES+cb'); url = orig;
      } else url = next;
      continue;
    }
    html = await r.text(); break;
  }
  return { status, html };
}
function pullJson(html, name) {
  const i = html.indexOf(name + ' = '); if (i < 0) return null;
  let s = html.indexOf('{', i), depth = 0, inStr = false, esc = false;
  for (let j = s; j < html.length; j++) {
    const c = html[j];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true; else if (c === '{') depth++; else if (c === '}') { depth--; if (!depth) { try { return JSON.parse(html.slice(s, j + 1)); } catch { return null; } } }
  }
  return null;
}
export function parseData(html) {
  const data = pullJson(html, 'ytInitialData');
  const key = (html.match(/"INNERTUBE_API_KEY":"([^"]+)"/) || [])[1];
  const ver = (html.match(/"INNERTUBE_CONTEXT_CLIENT_VERSION":"([^"]+)"/) || [])[1];
  return { data, key, ver };
}
// Walk any YouTube JSON: collect video items (lockupViewModel / playlistVideoRenderer / videoRenderer) and continuation tokens.
export function collect(node, items = [], conts = []) {
  (function w(o) {
    if (!o || typeof o !== 'object') return;
    if (o.lockupViewModel?.contentId && /VIDEO/.test(o.lockupViewModel.contentType || '')) {
      const l = o.lockupViewModel, m = l.metadata?.lockupMetadataViewModel;
      const rows = m?.metadata?.contentMetadataViewModel?.metadataRows?.map(r => r.metadataParts?.map(p => p.text?.content)) || [];
      const dur = (JSON.stringify(l.contentImage || '').match(/"text":"(\d+:\d{2}(?::\d{2})?)"/) || [])[1];
      items.push({ id: l.contentId, title: m?.title?.content, channel: (rows[0]?.[0] || '').trim(), views: rows[1]?.[0], age: rows[1]?.[1], dur });
      return;
    }
    if (o.playlistVideoRenderer || o.videoRenderer) {
      const v = o.playlistVideoRenderer || o.videoRenderer;
      items.push({ id: v.videoId, title: v.title?.runs?.[0]?.text, channel: (v.longBylineText || v.shortBylineText || v.ownerText)?.runs?.[0]?.text, views: v.viewCountText?.simpleText || v.shortViewCountText?.simpleText, age: v.publishedTimeText?.simpleText, dur: v.lengthText?.simpleText || (v.lengthSeconds ? String(v.lengthSeconds) : undefined) });
      return;
    }
    if (o.continuationCommand?.token) conts.push(o.continuationCommand.token);
    for (const k in o) w(o[k]);
  })(node);
  return { items, conts };
}
export async function more(key, ver, token) {
  const r = await fetch(`https://www.youtube.com/youtubei/v1/browse?key=${key}`, {
    method: 'POST', headers: { ...HEAD, cookie: cookieHeader(), 'content-type': 'application/json' }, signal: AbortSignal.timeout(25000),
    body: JSON.stringify({ context: { client: { clientName: 'WEB', clientVersion: ver, hl: 'en', gl: 'IN' } }, continuation: token }),
  });
  return r.ok ? r.json() : null;
}
export async function readPlaylist(id, max = 1500) {
  const { status, html } = await getHtml('https://www.youtube.com/playlist?list=' + id);
  const { data, key, ver } = parseData(html);
  if (!data) return { status, items: [], note: 'no data (len ' + html.length + ')' };
  let { items, conts } = collect(data);
  let token = conts[0], guard = 0;
  while (token && items.length < max && guard++ < 30) {
    const j = await more(key, ver, token); if (!j) break;
    const c = collect(j); items.push(...c.items); token = c.conts[0]; await sleep(250);
  }
  const seen = new Set(); items = items.filter(x => x.id && !seen.has(x.id) && seen.add(x.id));
  return { status, items };
}

// ---- number helpers (YouTube India shows "42 crore", "5.3 lakh", "13K", "1.3M") ----
export function parseViews(s) {
  if (!s) return 0;
  const m = String(s).replace(/,/g, '').match(/([\d.]+)\s*(crore|cr|lakh|k|m|b)?/i); if (!m) return 0;
  const n = parseFloat(m[1]), u = (m[2] || '').toLowerCase();
  return Math.round(n * ({ crore: 1e7, cr: 1e7, lakh: 1e5, k: 1e3, m: 1e6, b: 1e9 }[u] || 1));
}
export function parseAgeDays(s) {
  const m = String(s || '').match(/(\d+)\s*(second|minute|hour|day|d|week|wk|w|month|mo|year|yr|y)/i); if (!m) return null;
  const n = +m[1], u = m[2].toLowerCase();
  const per = u.startsWith('sec') || u.startsWith('min') || u.startsWith('hour') ? 0.5 / 24 : u === 'd' || u.startsWith('day') ? 1 : u.startsWith('w') ? 7 : u.startsWith('mo') ? 30 : 365;
  return Math.round(n * per);
}
export function parseDur(s) { if (!s) return 0; const p = String(s).split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : +s || 0; }
// kind: 'video' | 'playlist'
export async function search(q, { kind = 'video', pages = 3 } = {}) {
  const sp = kind === 'playlist' ? 'EgIQAw%253D%253D' : 'EgIQAQ%253D%253D';
  const { status, html } = await getHtml(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&sp=${sp}`);
  const { data, key, ver } = parseData(html); if (!data) return { status, items: [], lists: [] };
  const grab = j => {
    const c = collect(j), lists = [];
    (function w(o) { if (!o || typeof o !== 'object') return;
      if (o.lockupViewModel?.contentId && /PLAYLIST/.test(o.lockupViewModel.contentType || '')) { const m = o.lockupViewModel.metadata?.lockupMetadataViewModel; lists.push({ id: o.lockupViewModel.contentId, title: m?.title?.content, by: m?.metadata?.contentMetadataViewModel?.metadataRows?.[0]?.metadataParts?.[0]?.text?.content, n: JSON.stringify(o.lockupViewModel.contentImage || '').match(/"text":"(\d+)"/)?.[1] }); return; }
      if (o.playlistRenderer) { const p = o.playlistRenderer; lists.push({ id: p.playlistId, title: p.title?.simpleText, by: p.longBylineText?.runs?.[0]?.text, n: p.videoCount }); return; }
      for (const k in o) w(o[k]); })(j);
    return { ...c, lists };
  };
  let g = grab(data), items = g.items, lists = g.lists, token = g.conts[0], i = 1;
  while (token && i++ < pages) { const j = await more(key, ver, token); if (!j) break; const n = grab(j); items.push(...n.items); lists.push(...n.lists); token = n.conts[0]; await sleep(300); }
  return { status, items, lists };
}
// Watch page: embeddable? exact upload date, description (Topic uploads carry "Provided to YouTube by ... Artist ... Released on").
export async function watchInfo(id) {
  const { status, html } = await getHtml('https://www.youtube.com/watch?v=' + id);
  const pr = pullJson(html, 'ytInitialPlayerResponse'); if (!pr) return { id, status, ok: false };
  const vd = pr.videoDetails || {}, mf = pr.microformat?.playerMicroformatRenderer || {};
  return { id, status, ok: true, playable: pr.playabilityStatus?.status, embed: mf.isUnlisted === false ? undefined : undefined, embeddable: pr.playabilityStatus?.playableInEmbed ?? mf.embed != null, title: vd.title, author: vd.author, secs: +vd.lengthSeconds || 0, views: +vd.viewCount || 0, pub: mf.publishDate, cat: mf.category, desc: (vd.shortDescription || '').slice(0, 1500), live: vd.isLiveContent };
}

// ---- Fast search through YouTube's own JSON endpoint (small replies, far fewer throttles than loading whole pages) ----
let _kv = null;
async function keyVer() {
  if (_kv) return _kv;
  for (let i = 0; i < 4 && !_kv; i++) {
    const { html } = await getHtml('https://www.youtube.com/results?search_query=songs');
    const { key, ver } = parseData(html); if (key) _kv = { key, ver }; else await sleep(2000 * (i + 1));
  }
  if (!_kv) throw new Error('no innertube key');
  return _kv;
}
async function apiSearch(body) {
  const { key, ver } = await keyVer();
  const r = await fetch('https://www.youtube.com/youtubei/v1/search?key=' + key, {
    method: 'POST', headers: { ...HEAD, cookie: cookieHeader(), 'content-type': 'application/json' }, signal: AbortSignal.timeout(25000),
    body: JSON.stringify({ context: { client: { clientName: 'WEB', clientVersion: ver, hl: 'en', gl: 'IN' } }, ...body }),
  });
  if (!r.ok) return { status: r.status, j: null };
  try { return { status: r.status, j: await r.json() }; } catch { return { status: r.status, j: null }; }
}
// Returns { items } (videos). Retries with a growing pause when YouTube answers empty.
export async function searchApi(q, { pages = 3 } = {}) {
  let items = [], token = null, status = 0;
  for (let p = 0; p < pages; p++) {
    let res = null;
    for (let t = 0; t < 4; t++) {
      res = await apiSearch(p === 0 ? { query: q, params: 'EgIQAQ%3D%3D' } : { continuation: token });
      status = res.status;
      if (res.j) { const c = collect(res.j); if (c.items.length || p > 0) { items.push(...c.items); token = c.conts[0]; break; } }
      await sleep(1500 * (t + 1));
    }
    if (!token) break;
    await sleep(350);
  }
  return { status, items };
}
