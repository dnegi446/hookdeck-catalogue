// Step 2: collect EVIDENCE for each candidate song (no decisions here; decisions live in finalize.mjs so rules can change without re-fetching).
//   node tools/verify.mjs <shard> <shards>
// Sources (all free, no key):  YouTube's own "next" data (music credits card, description, people cards)  +  Apple iTunes Search (artist, genre, release date).
import fs from 'node:fs';
import { getHtml, parseData, sleep } from './yt.mjs';
import { mbSong, norm } from './names.mjs';

const shard = +(process.argv[2] || 0), shards = +(process.argv[3] || 1);
const MAX_MIN = +(process.env.VERIFY_MIN || 150);
const raw = JSON.parse(fs.readFileSync('data/raw.json', 'utf8')).songs;
let cache = {}; try { cache = JSON.parse(fs.readFileSync('data/verify-cache.json', 'utf8')); } catch (e) {}
const mine = raw.filter((_, i) => i % shards === shard);
const todo = mine.filter(s => !(cache[s.id] && cache[s.id].ver === 2));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
log('shard', shard + '/' + shards, 'songs', mine.length, 'cached', mine.length - todo.length, 'to fetch', todo.length);

const { html } = await getHtml('https://www.youtube.com/'); const { key, ver } = parseData(html);
if (!key) { console.error('no key'); process.exit(2); }
const H = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0 Safari/537.36', 'accept-language': 'en-IN,en;q=0.9', cookie: 'CONSENT=YES+cb; SOCS=CAESEwgDEgk0ODE3Nzk3MjQaAmVuIAEaBgiA_LyaBg', 'content-type': 'application/json' };
const ctx = { client: { clientName: 'WEB', clientVersion: ver, hl: 'en', gl: 'IN' } };
function* walk(o) { if (!o || typeof o !== 'object') return; yield o; for (const k in o) yield* walk(o[k]); }
const splitNames = s => String(s || '').split(/\s*(?:,|&|\||\band\b|\bfeat\.?|\bft\.?|\bx\b|\/|\+)\s*/i).map(x => x.trim()).filter(x => x && x.length > 1);

async function ytEvidence(id) {
  let j = null;
  for (let t = 0; t < 3 && !j; t++) {
    try { const r = await fetch('https://www.youtube.com/youtubei/v1/next?key=' + key, { method: 'POST', headers: H, body: JSON.stringify({ context: ctx, videoId: id }), signal: AbortSignal.timeout(25000) }); if (r.ok) j = await r.json(); } catch (e) {}
    if (!j) await sleep(2000 * (t + 1));
  }
  if (!j) return null;
  const music = [], people = []; let desc = '';
  for (const o of walk(j)) {
    const v = o.videoAttributeViewModel;
    if (v) { const sec = v.secondarySubtitle?.content; if (sec) music.push({ song: v.title, artists: splitNames(v.subtitle), album: sec }); else if (v.title) people.push({ name: v.title, d: v.subtitle || '' }); }
    if (!desc && o.attributedDescription?.content) desc = o.attributedDescription.content;
  }
  const credits = []; for (const m of desc.matchAll(/^\s*(?:singers?|sung by|vocals?|artists?|singer\/lyrics|performed by|music\s*&\s*vocals|voice|rapper)\s*[:\-–]\s*(.+)$/gim)) credits.push(...splitNames(m[1]));
  return { music: music.slice(0, 2), people: people.slice(0, 12), credits: credits.slice(0, 8), desc: desc.slice(0, 1200), tags: (desc.match(/#\w+/g) || []).slice(0, 25) };
}
let itBlocked = 0, itAt = 0;
async function itunes(term) {
  const wait = 3200 - (Date.now() - itAt); if (wait > 0) await sleep(wait); itAt = Date.now();
  for (let t = 0; t < 3; t++) {
    try {
      const r = await fetch('https://itunes.apple.com/search?entity=song&limit=10&country=IN&term=' + encodeURIComponent(term), { signal: AbortSignal.timeout(20000) });
      if (r.status === 403 || r.status === 429) { itBlocked++; await sleep(45000); continue; }
      if (!r.ok) return null; itBlocked = 0;
      const j = JSON.parse(await r.text()); return (j.results || []).map(x => ({ t: x.trackName, a: x.artistName, g: x.primaryGenreName, d: (x.releaseDate || '').slice(0, 10), c: x.collectionName }));
    } catch (e) { await sleep(1500); }
  }
  return null;
}
const baseName = t => norm(String(t).replace(/\(from[^)]*\)|\[from[^\]]*\]|\(feat[^)]*\)|\(original[^)]*\)|\(remaster[^)]*\)|\([^)]*version\)/gi, ' '));

const t0 = Date.now(); let n = 0, it = 0;
for (const s of todo) {
  if (Date.now() - t0 > MAX_MIN * 60 * 1000) { log('time box reached'); break; }
  const ev = await ytEvidence(s.id);
  if (!ev) { cache[s.id] = { id: s.id, ver: 2, fail: 1 }; continue; }
  // iTunes: look the song up by name + the best artist guess we have right now
  const guess = ev.music[0]?.artists?.[0] || ev.credits[0] || s.a?.[0] || s.pa?.[0] || '';
  const song = mbSong(s.rt || s.t, [guess, ...(s.a || [])], s.ch);
  if (guess && song && !itBlocked) {
    const res = await itunes(song + ' ' + guess); it++;
    if (res) {
      const sn = baseName(song), gn = norm(guess).split(' ').filter(w => w.length > 2);
      ev.it = res.filter(x => { const tn = baseName(x.t); return (tn === sn || (sn.length >= 4 && (tn.includes(sn) || sn.includes(tn)))) && gn.some(w => norm(x.a).includes(w)); }).slice(0, 5);
    } else ev.it = null;
  }
  cache[s.id] = { id: s.id, ver: 2, ...ev, at: Date.now() };
  if (++n % 100 === 0) { log('done', n + '/' + todo.length, 'itunes', it, 'blocked', itBlocked); fs.writeFileSync('data/verify-shard-' + shard + '.json', JSON.stringify(Object.fromEntries(mine.filter(x => cache[x.id]).map(x => [x.id, cache[x.id]])))); }
  await sleep(450);
}
fs.writeFileSync('data/verify-shard-' + shard + '.json', JSON.stringify(Object.fromEntries(mine.filter(x => cache[x.id]).map(x => [x.id, cache[x.id]]))));
log('shard finished', n, 'fetched; itunes calls', it, 'blocked', itBlocked);
