// Step 2b: RESCUE the songs that could not be verified (pending). Idea: break the title into keywords, search free public song
// catalogues by those keywords, and accept a result only if it is the SAME recording (title matches AND length matches within seconds).
//   node tools/rescue.mjs <shard> <shards>      needs data/raw.json + data/pending.json (run finalize once first)
// Sources (free, no key): JioSaavn catalogue (gives language + artists per recording), Deezer catalogue (gives main artist + length).
import fs from 'node:fs';
import { mbSong, norm } from './names.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shard = +(process.argv[2] || 0), shards = +(process.argv[3] || 1);
const MAX_MIN = +(process.env.RESCUE_MIN || 60);
const t0 = Date.now();
const raw = new Map(JSON.parse(fs.readFileSync('data/raw.json', 'utf8')).songs.map(s => [s.id, s]));
const pend = JSON.parse(fs.readFileSync('data/pending.json', 'utf8')).items.filter(p => ['lang-unverified', 'artist-unverified', 'lang-ambiguous', 'artist-language-conflict'].includes(p.why));
let cache = {}; try { cache = JSON.parse(fs.readFileSync('data/rescue-cache.json', 'utf8')); } catch (e) {}
const mine = pend.filter((_, i) => i % shards === shard);
const todo = mine.filter(p => !cache[p.id] || cache[p.id].ver !== 1);
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
log('rescue shard', shard + '/' + shards, 'pending', mine.length, 'to search', todo.length);

const UA = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0 Safari/537.36', 'accept-language': 'en-IN,en;q=0.9' };
async function getJson(u) {
  for (let t = 0; t < 3; t++) {
    try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(20000) }); if (r.status === 429 || r.status >= 500) { await sleep(3000 * (t + 1)); continue; } return await r.json(); }
    catch (e) { await sleep(1500 * (t + 1)); }
  }
  return null;
}
const dec = s => String(s || '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'");
const stripT = s => norm(dec(s).replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\b(from|ft|feat)\b.*$/i, ' '));
const JUNKQ = /\b(official|full|video|lyrical|lyric|lyrics|audio|song|songs|hd|4k|music|new|latest|remastered|version|with|visualizer|out now|film|movie|status|reels?)\b/gi;
function queries(p, s) {
  const known = [...(s.a || []), ...(s.pa || [])];
  const out = [];
  const full = mbSong(s.rt || s.t, known, s.ch);
  const parts = String(s.t || '').split('|')[0].replace(/\[[^\]]*\]|\([^)]*\)|#\S+/g, ' ').split(/\s+[-–]\s+|\s*:\s+/).map(x => x.replace(JUNKQ, ' ').replace(/\s+/g, ' ').trim()).filter(x => x.length >= 3);
  for (const q of [full, ...parts]) { const w = norm(q).split(' ').slice(0, 6).join(' '); if (w.length >= 3 && !out.includes(w)) out.push(w); }
  return out.slice(0, 3);
}
const titleOk = (cand, q) => { const c = stripT(cand); if (!c || !q) return false; if (c === q) return true; const cw = c.split(' ').length, qw = q.split(' ').length; return (qw >= 2 && c.includes(q)) || (cw >= 2 && q.includes(c)); };
const SAAVN = 'https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&n=8&p=1&q=';
const DEEZ = 'https://api.deezer.com/search?limit=8&q=';
const splitA = x => String(x || '').split(',').map(a => dec(a).trim()).filter(Boolean);

async function rescue(p) {
  const s = raw.get(p.id); if (!s) return null;
  const known = new Set([...(s.a || []), ...(s.pa || []), ...(p.a || [])].map(norm));
  const hits = [], tried = [];
  for (const q of queries(p, s)) {
    tried.push(q);
    const j = await getJson(SAAVN + encodeURIComponent(q)); await sleep(500);
    for (const x of (j?.results || [])) {
      const dur = +x.duration, dd = Math.abs(dur - s.d); if (!dur || !titleOk(x.song, q)) continue;
      const ar = splitA(x.primary_artists), overlap = ar.some(a => known.has(norm(a)));
      if (dd <= 6 || (overlap && dd <= 45)) hits.push({ src: 'saavn', title: dec(x.song), lang: String(x.language || '').toLowerCase(), artists: ar.slice(0, 6), dd, strong: dd <= 6 });
    }
    const k = await getJson(DEEZ + encodeURIComponent(q)); await sleep(500);
    for (const x of (k?.data || [])) {
      const dd = Math.abs((x.duration || 0) - s.d); if (!x.duration || !titleOk(x.title, q)) continue;
      const overlap = known.has(norm(x.artist?.name || ''));
      if (dd <= 6 || (overlap && dd <= 45)) hits.push({ src: 'deezer', title: dec(x.title), artists: [dec(x.artist?.name)], dd, strong: dd <= 6 });
    }
    if (hits.some(h => h.src === 'saavn' && h.strong) && hits.some(h => h.src === 'deezer' && h.strong)) break;
  }
  hits.sort((a, b) => a.dd - b.dd);
  return { ver: 1, q: tried, hits: hits.slice(0, 4) };
}

let done = 0, hit = 0;
for (const p of todo) {
  if ((Date.now() - t0) / 60000 > MAX_MIN) { log('time box reached'); break; }
  const r = await rescue(p); if (!r) continue;
  cache[p.id] = r; done++; if (r.hits.length) hit++;
  if (done % 50 === 0) log('searched', done, 'with a match', hit);
}
log('done', done, 'matched', hit);
const out = {}; for (const p of mine) if (cache[p.id]) out[p.id] = cache[p.id];
fs.writeFileSync(`data/rescue-shard-${shard}.json`, JSON.stringify(out));
